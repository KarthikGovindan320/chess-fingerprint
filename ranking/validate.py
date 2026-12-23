import numpy as np, json

a = np.fromfile("data/decisions0.bin", dtype="<f4").reshape(-1, 407)
v = a[:, 1:].reshape(-1, 7, 58)
y = a[:, 0].astype(int)
v = v - v.mean(1, keepdims=True)


def evaluate(z):
    p = np.exp(z - z.max(1, keepdims=True))
    p /= p.sum(1, keepdims=True)
    print(
        "correct, loss", sum(p.argmax(1) == y), -np.log(p[np.arange(len(y)), y]).mean()
    )
    for l, h in [(0.0, 0.35), (0.35, 0.5), (0.5, 0.75), (0.75, 1.01)]:
        group = (p.max(1) >= l) & (p.max(1) < h)
        print(l, group.sum(), (p.argmax(1)[group] == y[group]).sum())


old = v[:, :, :28] @ json.load(open("ranking/weights.json"))
evaluate(old)
net = json.load(open("ranking/choice.json"))
x = np.clip(v / net["scale"], -6, 6)
for i, m in enumerate(net["layers"]):
    if i:
        x = np.maximum(0, x)
    x = x @ np.array(m["w"]).T + m["b"]
new = x.squeeze(-1)
evaluate(new)
evaluate((old + new) / 2)
