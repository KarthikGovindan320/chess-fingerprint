"""Fit shared candidate scores. Query metadata and player IDs never enter the features."""

import gzip, json
import torch
from torch import nn
import numpy as np
from pathlib import Path

torch.manual_seed(42)
device = "cuda" if torch.cuda.is_available() else "cpu"


def read(n):
    with gzip.open(str(n) + ".gz") as f:
        return np.frombuffer(f.read(), dtype="<f4").reshape(-1, 407)


def unpack(a):
    x = torch.tensor(a[:, 1:], device=device).reshape(-1, 7, 58)
    return x - x.mean(1, keepdim=True), torch.tensor(a[:, 0], device=device).long()


x, y = unpack(np.concatenate([read(100), read(300)]))
v, t = unpack(read(0))
scale = x.square().mean((0, 1)).sqrt().clamp(min=0.001)
x = (x / scale).clamp(-6, 6)
v = (v / scale).clamp(-6, 6)
print(device, len(x), len(v))
loss = nn.CrossEntropyLoss()
best = 999
for hidden in (0, 32, 96):
    net = (
        nn.Sequential(
            nn.Linear(58, hidden), nn.ReLU(), nn.Dropout(0.35), nn.Linear(hidden, 1)
        )
        if hidden
        else nn.Sequential(nn.Linear(58, 1))
    ).to(device)
    opt = torch.optim.AdamW(
        net.parameters(), lr=0.003 if hidden else 0.01, weight_decay=0.05
    )
    best_local = 999
    for epoch in range(40):
        net.train()
        for ids in torch.randperm(len(x), device=device).split(512):
            opt.zero_grad()
            l = loss(net(x[ids]).squeeze(-1), y[ids])
            l.backward()
            opt.step()
        net.eval()
        with torch.no_grad():
            z = net(v).squeeze(-1)
            score = loss(z, t).item()
            if score < best_local:
                best_local = score
                record = [hidden, epoch + 1, score, int((z.argmax(1) == t).sum())]
            if score < best:
                best = score
                out = dict(
                    scale=scale.tolist(),
                    layers=[
                        dict(w=m.weight.tolist(), b=m.bias.tolist())
                        for m in net
                        if isinstance(m, nn.Linear)
                    ],
                    validation=record,
                )
                Path("choice.json").write_text(json.dumps(out))
    print(record)
