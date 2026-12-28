"""Ties the VAE and the transformer together: training loss and autoregressive rollout."""
import torch
import torch.nn as nn
import torch.nn.functional as F
from .actions import ACTION_DIM
from .dit import ActionDiT
from .vae3d import CausalVAE3D


def group_actions(a):
    """B F A per-frame actions, F = 4k + 1  ->  B k+1 4 A (the first frame's action is repeated)."""
    a = torch.cat([a[:, :1].expand(-1, 3, -1), a], 1)
    return a.view(a.shape[0], -1, 4, a.shape[-1])


class WorldModel(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.cfg, self.vae, self.dit = cfg, CausalVAE3D(cfg.z_dim, cfg.vae_dim), ActionDiT(cfg)

    def loss(self, video, actions):
        """Rectified flow: predict (data - noise) at an independent noise level per latent frame."""
        with torch.no_grad():
            z = self.vae.encode(video)[0]
        t = torch.sigmoid(torch.randn(z.shape[0], z.shape[2], device=z.device))       # 1 = clean
        n, k = torch.randn_like(z), t[:, None, :, None, None]
        return F.mse_loss(self.dit(k * z + (1 - k) * n, t, group_actions(actions)), z - n)

    @torch.no_grad()
    def rollout(self, video, actions, future, steps=8):
        """video: B 3 F H W history, actions: B F A, future: B 4m A -> the 4m frames that follow."""
        assert future.shape[1] % 4 == 0 and future.shape[-1] == ACTION_DIM
        z, acts = self.vae.encode(video)[0], group_actions(torch.cat([actions, future], 1))
        known = z.shape[2]
        for i in range(future.shape[1] // 4):
            x = torch.randn_like(z[:, :, :1])
            for s in range(steps):
                ctx = torch.cat([z, x], 2)[:, :, -self.cfg.max_latents:]
                T = ctx.shape[2]
                t = torch.ones(z.shape[0], T, device=z.device); t[:, -1] = s / steps
                a = acts[:, :known + i + 1][:, -T:]
                x = x + self.dit(ctx, t, a)[:, :, -1:] / steps
            z = torch.cat([z, x], 2)
        return self.vae.decode(z)[:, :, -future.shape[1]:].clamp(-1, 1)
