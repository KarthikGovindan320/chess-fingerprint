import torch, numpy as np, gzip, time, json
from torch import nn
from torch.nn import functional as F

torch.manual_seed(73)


class Policy(nn.Module):
    def __init__(self):
        super().__init__()
        self.blocks = nn.ModuleList(
            nn.Sequential(
                nn.Conv2d(16 if i == 0 else 32, 32, 3, padding=1, bias=False),
                nn.BatchNorm2d(32),
            )
            for i in range(5)
        )
        self.head = nn.Conv2d(32, 36, 1)

    def forward(self, r):
        x = F.one_hot(r[:, :64], 14).float()
        prev = (r[:, 64:66, None] == sq).transpose(1, 2)
        x = torch.cat((x, prev), 2).view(-1, 8, 8, 16).permute(0, 3, 1, 2).half()
        x = F.relu(self.blocks[0](x))
        for i in (1, 3):
            x = F.relu(x + self.blocks[i + 1](F.relu(self.blocks[i](x))))
        h = self.head(x).flatten(2).transpose(1, 2)
        a, b = r[:, 68::2], r[:, 69::2]
        dest = torch.where(b < 64, b, 56 + b % 8)
        # Pair compatibility plus independent source/destination scores.
        scores = (
            torch.bmm(h[:, :, :16], h[:, :, 16:32].transpose(1, 2)) * 0.25
            + h[:, :, 32, None]
            + h[:, None, :, 33]
        )
        y = scores.flatten(1).gather(1, a * 64 + dest).float()
        y = y - 5 * ((b >= 64) & (b < 88))
        return y.masked_fill(opts >= r[:, 66, None], -1e5)


def export():
    layers = []
    for block in net.blocks:
        layers.append(torch.nn.utils.fuse_conv_bn_eval(*block))
    layers.append(net.head)
    json.dump(
        [
            dict(
                w=l.weight.permute(2, 3, 1, 0).detach().cpu().flatten().tolist(),
                b=l.bias.detach().cpu().tolist(),
            )
            for l in layers
        ],
        open("weights.json", "w"),
    )


sq = torch.arange(64, device="cuda")
opts = torch.arange(96, device="cuda")


def load(i):
    return torch.from_numpy(
        np.frombuffer(gzip.open(f"p{i}.gz").read(), dtype=np.uint8)
        .reshape(-1, 260)
        .copy()
    ).cuda()


train = torch.cat([load(i) for i in range(4)])
valid = load(4)
print(len(train), len(valid), torch.cuda.get_device_name())
net = Policy().to("cuda", memory_format=torch.channels_last)
opt = torch.optim.AdamW(net.parameters(), fused=True)
batch = 1024
epochs = 10
sched = torch.optim.lr_scheduler.OneCycleLR(
    opt, 0.004, epochs=epochs, steps_per_epoch=-(-len(train) // batch), pct_start=0.12
)
scaler = torch.amp.GradScaler("cuda")
best = 100
for e in range(epochs):
    t = time.time()
    net.train()
    for idx in torch.randperm(len(train), device="cuda").split(batch):
        r = train[idx].long()
        opt.zero_grad(set_to_none=True)
        with torch.autocast("cuda"):
            loss = F.cross_entropy(net(r), r[:, 67])
        scaler.scale(loss).backward()
        scaler.step(opt)
        scaler.update()
        sched.step()
    net.eval()
    with torch.no_grad(), torch.autocast("cuda"):
        logits = torch.cat([net(r.long()) for r in valid.split(batch)])
        v = F.cross_entropy(logits, valid[:, 67].long()).item()
        acc = (logits.argmax(1) == valid[:, 67]).float().mean().item()
    print(e, v, acc, time.time() - t)
    if v < best:
        best = v
        export()
