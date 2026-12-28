from dataclasses import dataclass


@dataclass
class WorldModelConfig:
    height: int = 144
    width: int = 256
    z_dim: int = 8            # latent channels
    vae_dim: int = 48
    dim: int = 384            # transformer width
    depth: int = 8
    heads: int = 6
    patch: int = 2
    max_latents: int = 32     # temporal context, in latent frames
    # The VAE shrinks space 16x and time 4x; the first frame is encoded alone.

    @property
    def latent_hw(self):
        return self.height // 16, self.width // 16


TINY = WorldModelConfig(height=48, width=80, z_dim=4, vae_dim=8, dim=48, depth=2, heads=4, patch=1, max_latents=8)
