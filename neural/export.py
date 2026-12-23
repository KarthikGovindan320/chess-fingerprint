import numpy as np, torch, json
from train import Net, F, middle
from pathlib import Path

net = Net().eval()
net.load_state_dict(torch.load("net.pt", map_location="cpu", weights_only=True))
blob = open("weights.bin", "wb")


def write(t):
    blob.write(t.detach().cpu().numpy().astype("<f4").tobytes())


@torch.no_grad()
def matrix(t):
    scale = t.abs().amax(1, keepdim=True).clamp_min(1e-8) / 127
    q = (t / scale).round().to(torch.int8)
    write(scale)
    blob.write(q.numpy().tobytes())
    t.copy_(q * scale)


with torch.no_grad():
    matrix(net.moves.weight)
    for i in [0, 4, 8]:
        layer, bn = net.body[i], net.body[i + 1]
        fused = torch.nn.utils.fuse_linear_bn_eval(layer, bn)
        matrix(fused.weight)
        write(fused.bias)
        net.body[i] = fused
        net.body[i + 1] = torch.nn.Identity()
    head = F.normalize(net.head.weight)
    matrix(head)
net.cuda()


def load(f, skip):
    x = torch.tensor(np.load(f + ".npy"), device="cuda", dtype=torch.int32)
    if skip:
        x[:, 1:11] = 0
    return x


@torch.no_grad()
def encode(x):
    return torch.cat([net.embed(b) for b in x.split(4096)])


def evaluate(z, targets, head):
    rows = []
    for n in [1, 5, 10, 30]:
        q = z[:, :n].mean(1) @ head.T
        order = q.argsort(descending=True)
        pos = (order == targets[:, None]).int().argmax(1)
        rows.append([n, len(q), int((pos == 0).sum()), int((pos < 10).sum())])
    return rows


report = {}
for skip in [True] if middle else [False, True]:
    train = load("masters0", skip)
    test = load("masters1", skip)
    z = encode(train)
    centers = torch.stack([z[train[:, -1] == i].mean(0) for i in range(12)])
    mu = centers.mean(0)
    proto = F.normalize(centers - mu)
    write(mu)
    write(proto)
    z = encode(test) - mu
    report["masters" + str(int(skip))] = []
    for n in [1, 5, 10]:
        scores = z.view(-1, n, 256).mean(1) @ proto.T
        report["masters" + str(int(skip))].append(
            [n, len(scores), int((scores.argmax(1) == test[::n, -1]).sum())]
        )
    x = load("2", skip)
    y = x[:, -1].long()
    counts = y.bincount(minlength=4096)
    ids = torch.where(counts >= 30)[0]
    starts = (counts.cumsum(0) - counts)[ids]
    ix = y.argsort(stable=True)[starts[:, None] + torch.arange(30, device="cuda")]
    test = x[ix.flatten()]
    z = encode(test).reshape(-1, 30, 256)
    report["online" + str(int(skip))] = evaluate(z, ids, head.cuda())
    if middle or not skip:
        Path("fixture.json").write_text(
            json.dumps(
                [
                    test[0].tolist(),
                    z[0, 0].tolist(),
                    (z[0, 0] @ head.cuda().T).topk(5).indices.tolist(),
                ]
            )
        )
blob.close()
print(report)
Path("results.json").write_text(json.dumps(report, indent=2))
