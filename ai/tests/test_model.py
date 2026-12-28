"""python -m unittest discover -s tests   (run inside ai/)"""
import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent))
import torch
from worldforge_ai.actions import ACTION_DIM
from worldforge_ai.config import TINY
from worldforge_ai.world_model import WorldModel, group_actions


class ModelTest(unittest.TestCase):
    def setUp(self):
        torch.manual_seed(0)
        self.m = WorldModel(TINY)
        self.v = torch.rand(1, 3, 9, TINY.height, TINY.width) * 2 - 1
        self.a = torch.rand(1, 9, ACTION_DIM)

    def test_shapes(self):
        z = self.m.vae.encode(self.v)[0]
        self.assertEqual(tuple(z.shape), (1, TINY.z_dim, 3, *TINY.latent_hw))
        self.assertEqual(self.m.vae.decode(z).shape, self.v.shape)
        self.assertEqual(self.m.rollout(self.v, self.a, torch.zeros(1, 8, ACTION_DIM), 2).shape[2], 8)

    def test_vae_is_causal(self):
        w = self.v.clone(); w[:, :, 5:] = 0                       # change only later frames
        a, b = self.m.vae.encode(self.v)[0], self.m.vae.encode(w)[0]
        torch.testing.assert_close(a[:, :, :2], b[:, :, :2]); self.assertFalse(torch.allclose(a[:, :, 2], b[:, :, 2]))

    def test_transformer_is_causal_and_uses_actions(self):
        for q in self.m.dit.parameters():
            torch.nn.init.normal_(q, std=.05)
        z, t, act = torch.randn(1, TINY.z_dim, 3, *TINY.latent_hw), torch.full((1, 3), .5), group_actions(self.a)
        y = self.m.dit(z, t, act)
        z2, act2 = z.clone(), act.clone(); z2[:, :, 2] += 1; act2[:, 2] += 1
        torch.testing.assert_close(self.m.dit(z2, t, act)[:, :, :2], y[:, :, :2], atol=1e-5, rtol=1e-4)
        y2 = self.m.dit(z, t, act2)
        torch.testing.assert_close(y2[:, :, :2], y[:, :, :2], atol=1e-5, rtol=1e-4); self.assertFalse(torch.allclose(y2[:, :, 2], y[:, :, 2]))

    def test_loss_goes_down(self):
        opt = torch.optim.AdamW(self.m.dit.parameters(), 3e-3); losses = []
        for _ in range(80):
            l = self.m.loss(self.v, self.a); opt.zero_grad(); l.backward(); opt.step(); losses.append(l.item())
        self.assertLess(sum(losses[-15:]), sum(losses[:15]) * .85)


if __name__ == "__main__":
    unittest.main()
