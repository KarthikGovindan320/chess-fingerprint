import json, numpy as np


def load(name):
    y, x = zip(*json.load(open("data/" + name + ".json")))
    x = np.array(x)
    return x - x.mean(1, keepdims=True), np.array(y)


x, y = load("fit")
v, t = load("valid")
scale = np.maximum(x.std((0, 1)), 1e-7)
x /= scale
v /= scale


def softmax(z):
    p = np.exp(z - z.max(1, keepdims=True))
    return p / p.sum(1, keepdims=True)


def accuracy(z, y):
    return np.mean(z.argmax(1) == y), -np.log(softmax(z)[np.arange(len(y)), y]).mean()


def fit(reg):
    w = np.zeros(x.shape[2])
    for iteration in range(12):
        p = softmax(x @ w)
        err = p - np.eye(7)[y]
        grad = x.reshape(-1, len(w)).T @ err.ravel() + reg * w
        diff = x - (x * p[:, :, None]).sum(1, keepdims=True)
        h = x.reshape(-1, len(w)).T @ (p[:, :, None] * diff).reshape(-1, len(w))
        w -= np.linalg.solve(h + reg * np.eye(len(w)), grad)
    return w


best = 1e9
for reg in [5, 25, 100, 500, 1500]:
    w = fit(reg)
    acc, loss = accuracy(v @ w, t)
    print(reg, acc, loss)
    if loss < best:
        best = loss
        json.dump((w / scale).tolist(), open("ranking/weights.json", "w"))
