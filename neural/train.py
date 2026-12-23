import torch, numpy as np, time, os
from torch import nn
import torch.nn.functional as F

torch.manual_seed(731)
middle = os.environ.get("MIDDLE") == "1"


class Net(nn.Module):
    def __init__(self):
        super().__init__()
        self.moves = nn.Embedding(1542, 128 if middle else 64, padding_idx=0)
        self.body = nn.Sequential(
            nn.Linear(1024 if middle else 960, 512),
            nn.BatchNorm1d(512),
            nn.ReLU(),
            nn.Dropout(0.30),
            nn.Linear(512, 384),
            nn.BatchNorm1d(384),
            nn.ReLU(),
            nn.Dropout(0.25),
            nn.Linear(384, 256),
            nn.BatchNorm1d(256),
        )
        self.head = nn.Linear(256, 4096, bias=False)

    def embed(self, x):
        m = x[:, 11:49] if middle else x[:, 1:49]
        idx = m + (m != 0) * x[:, :1] * 771
        e = self.moves(idx)
        if middle:
            # First three post-opening turns plus five non-overlapping phases.
            chunks = [
                e[:, a:b].sum(1) / (b - a) ** 0.5
                for a, b in [(0, 3), (3, 7), (7, 14), (14, 24), (24, 38)]
            ]
            return F.normalize(
                self.body(torch.cat([e[:, :3].flatten(1), *chunks], 1)).float()
            )
        pools = [e[:, a:b].sum(1) / 4 for a, b in [(0, 10), (10, 20), (20, 48)]]
        h = torch.cat([e[:, :12].flatten(1), *pools], 1)
        return F.normalize(self.body(h).float())

    def forward(self, x):
        z = self.embed(x)
        return F.linear(z, F.normalize(self.head.weight)) * 32


def train():
    data = torch.tensor(
        np.concatenate([np.load(f"{i}.npy") for i in range(2)]),
        device="cuda",
        dtype=torch.int32,
    )
    net = Net().cuda()
    print(
        len(data),
        sum(p.numel() for p in net.parameters()),
        torch.cuda.get_device_name(),
        flush=True,
    )
    opt = torch.optim.AdamW(net.parameters(), lr=0.004, fused=True)
    scaler = torch.amp.GradScaler("cuda")
    epochs = 18 if middle else 14
    sch = torch.optim.lr_scheduler.CosineAnnealingLR(opt, epochs, eta_min=0.0003)
    for epoch in range(epochs):
        start = time.time()
        total = torch.zeros(2, device="cuda")
        for ix in torch.randperm(len(data), device="cuda").split(4096):
            x = data[ix]
            if not middle:
                mask = torch.rand((len(ix), 1), device="cuda") < 0.12
                x[:, 1:11].masked_fill_(mask, 0)
            y = x[:, -1].long()
            opt.zero_grad(set_to_none=True)
            with torch.autocast("cuda", dtype=torch.float16):
                out = net(x)
                loss = F.cross_entropy(out, y)
            scaler.scale(loss).backward()
            scaler.step(opt)
            scaler.update()
            total[0] += loss.detach() * len(ix)
            total[1] += (out.detach().argmax(1) == y).sum()
        sch.step()
        print(epoch + 1, (total / len(data)).tolist(), time.time() - start, flush=True)
        torch.save(net.state_dict(), "next.pt")
        os.replace("next.pt", "net.pt")


if __name__ == "__main__":
    train()
