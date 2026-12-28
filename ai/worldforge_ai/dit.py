"""Action-conditioned diffusion transformer.

Blocks alternate spatial attention inside a frame with causal temporal attention across frames.
Diffusion time and the player's action are per-frame conditions applied by adaptive layer norm.
Each latent frame has its own noise level (diffusion forcing), so clean history and noisy
future share one forward pass and rollouts can continue indefinitely."""
import math
import torch
import torch.nn as nn
import torch.nn.functional as F
from .actions import ACTION_DIM


def sinusoid(t, dim):
    f = torch.exp(-math.log(1e4) * torch.arange(dim // 2, device=t.device) / (dim // 2))
    a = t[..., None].float() * 1000 * f
    return torch.cat([a.cos(), a.sin()], -1)


class Attention(nn.Module):
    def __init__(self, dim, heads):
        super().__init__()
        self.h, self.qkv, self.out = heads, nn.Linear(dim, dim * 3), nn.Linear(dim, dim)

    def forward(self, x, causal=False):
        b, n, d = x.shape
        q, k, v = self.qkv(x).view(b, n, 3, self.h, d // self.h).permute(2, 0, 3, 1, 4)
        return self.out(F.scaled_dot_product_attention(q, k, v, is_causal=causal).transpose(1, 2).reshape(b, n, d))


class Block(nn.Module):
    def __init__(self, dim, heads):
        super().__init__()
        self.norms = nn.ModuleList(nn.LayerNorm(dim, elementwise_affine=False) for _ in range(3))
        self.space, self.time = Attention(dim, heads), Attention(dim, heads)
        self.mlp = nn.Sequential(nn.Linear(dim, dim * 4), nn.GELU(), nn.Linear(dim * 4, dim))
        self.ada = nn.Sequential(nn.SiLU(), nn.Linear(dim, dim * 9))
        nn.init.zeros_(self.ada[1].weight); nn.init.zeros_(self.ada[1].bias)      # start as identity

    def forward(self, x, c):                                  # x: B T S D   c: B T D
        b, t, s, d = x.shape
        m = self.ada(c)[:, :, None].chunk(9, -1)
        mod = lambda i: self.norms[i](x) * (1 + m[3 * i + 1]) + m[3 * i]
        x = x + m[2] * self.space(mod(0).reshape(b * t, s, d)).view(b, t, s, d)
        y = mod(1).transpose(1, 2).reshape(b * s, t, d)
        x = x + m[5] * self.time(y, causal=True).view(b, s, t, d).transpose(1, 2)
        return x + m[8] * self.mlp(mod(2))


class ActionDiT(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.cfg, p, (h, w) = cfg, cfg.patch, cfg.latent_hw
        self.grid = (h // p, w // p)
        assert (h % p, w % p) == (0, 0), "latent size must be divisible by the patch size"
        self.inp = nn.Linear(cfg.z_dim * p * p, cfg.dim)
        self.pos_s = nn.Parameter(torch.randn(1, 1, self.grid[0] * self.grid[1], cfg.dim) * 0.02)
        self.pos_t = nn.Parameter(torch.randn(1, cfg.max_latents, 1, cfg.dim) * 0.02)
        self.t_emb = nn.Sequential(nn.Linear(cfg.dim, cfg.dim), nn.SiLU(), nn.Linear(cfg.dim, cfg.dim))
        # one latent frame covers four video frames, so it sees four actions
        self.a_emb = nn.Sequential(nn.Linear(ACTION_DIM * 4, cfg.dim), nn.SiLU(), nn.Linear(cfg.dim, cfg.dim))
        self.blocks = nn.ModuleList(Block(cfg.dim, cfg.heads) for _ in range(cfg.depth))
        self.norm, self.ada = nn.LayerNorm(cfg.dim, elementwise_affine=False), nn.Linear(cfg.dim, cfg.dim * 2)
        self.out = nn.Linear(cfg.dim, cfg.z_dim * p * p)
        for l in (self.out, self.ada):
            nn.init.zeros_(l.weight); nn.init.zeros_(l.bias)

    def forward(self, z, t, actions):
        """z: B C T H W latents   t: B T noise level in 0..1   actions: B T 4 ACTION_DIM   -> velocity like z"""
        b, c, T, H, W = z.shape
        p, (gh, gw) = self.cfg.patch, self.grid
        x = z.permute(0, 2, 3, 4, 1).reshape(b, T, gh, p, gw, p, c).transpose(3, 4).reshape(b, T, gh * gw, p * p * c)
        x = self.inp(x) + self.pos_s + self.pos_t[:, :T]
        k = self.t_emb(sinusoid(t, self.cfg.dim)) + self.a_emb(actions.flatten(2))
        for blk in self.blocks:
            x = blk(x, k)
        s, g = self.ada(k)[:, :, None].chunk(2, -1)
        x = self.out(self.norm(x) * (1 + g) + s)
        return x.view(b, T, gh, gw, p, p, c).transpose(3, 4).reshape(b, T, H, W, c).permute(0, 4, 1, 2, 3)
