"""3D causal video VAE. Every temporal convolution pads on the past side only, so a latent never
depends on later frames and video can be encoded or decoded as it streams in."""
import torch
import torch.nn as nn
import torch.nn.functional as F


class CausalConv3d(nn.Conv3d):
    def __init__(self, c_in, c_out, k=3, stride=(1, 1, 1)):
        super().__init__(c_in, c_out, k, stride=stride, padding=0)
        self.t_pad, self.s_pad = k - 1, k // 2

    def forward(self, x):                                     # x: B C T H W
        x = F.pad(x, (self.s_pad,) * 4)
        x = torch.cat([x[:, :, :1].expand(-1, -1, self.t_pad, -1, -1), x], 2)   # repeat the first frame
        return super().forward(x)


class FrameNorm(nn.Module):
    """GroupNorm within each frame; pooling over time would leak the future."""

    def __init__(self, c):
        super().__init__()
        self.n = nn.GroupNorm(min(8, c), c)

    def forward(self, x):
        b, c, t, h, w = x.shape
        return self.n(x.transpose(1, 2).reshape(b * t, c, h, w)).view(b, t, c, h, w).transpose(1, 2)


class Res(nn.Module):
    def __init__(self, c_in, c_out):
        super().__init__()
        self.a = nn.Sequential(FrameNorm(c_in), nn.SiLU(), CausalConv3d(c_in, c_out))
        self.b = nn.Sequential(FrameNorm(c_out), nn.SiLU(), CausalConv3d(c_out, c_out))
        self.skip = nn.Conv3d(c_in, c_out, 1) if c_in != c_out else nn.Identity()

    def forward(self, x):
        return self.skip(x) + self.b(self.a(x))


class Up(nn.Module):
    def __init__(self, c, time):
        super().__init__()
        self.time, self.conv = time, CausalConv3d(c, c)

    def forward(self, x):
        x = F.interpolate(x, scale_factor=(1, 2, 2), mode="nearest")
        if self.time:                                         # T -> 2T - 1: the first latent stands for one frame
            x = torch.cat([x[:, :, :1], x[:, :, 1:].repeat_interleave(2, 2)], 2)
        return self.conv(x)


class CausalVAE3D(nn.Module):
    """RGB video in [-1, 1], 4k+1 frames <-> k+1 latents at 1/16 resolution."""

    def __init__(self, z=8, dim=48):
        super().__init__()
        c = [dim, dim * 2, dim * 4, dim * 4]
        time = [False, True, True, False]
        enc, dec, prev = [CausalConv3d(3, dim)], [], dim
        for ch, t in zip(c, time):
            enc += [Res(prev, ch), CausalConv3d(ch, ch, 3, stride=(2 if t else 1, 2, 2))]
            prev = ch
        self.enc = nn.Sequential(*enc, Res(prev, prev), FrameNorm(prev), nn.SiLU(), CausalConv3d(prev, z * 2))
        dec = [CausalConv3d(z, prev), Res(prev, prev)]
        for ch, t in zip(reversed(c), reversed(time)):
            dec += [Res(prev, ch), Up(ch, t)]
            prev = ch
        self.dec = nn.Sequential(*dec, Res(prev, dim), FrameNorm(dim), nn.SiLU(), CausalConv3d(dim, 3))

    def encode(self, video, sample=False):
        assert video.shape[2] % 4 == 1, "video needs 4k + 1 frames"
        mu, logvar = self.enc(video).chunk(2, 1)
        logvar = logvar.clamp(-20, 10)
        return (mu + torch.randn_like(mu) * (logvar / 2).exp() if sample else mu), mu, logvar

    def decode(self, z):
        return self.dec(z)

    def loss(self, video, kl=1e-6):
        z, mu, logvar = self.encode(video, sample=True)
        rec = F.l1_loss(self.decode(z), video)
        return rec + kl * 0.5 * (mu.pow(2) + logvar.exp() - 1 - logvar).sum(1).mean(), rec
