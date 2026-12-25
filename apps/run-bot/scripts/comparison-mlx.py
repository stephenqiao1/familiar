"""One shared Qwen3.5 process. Read isolated batches and return only menu probabilities."""
import json
import resource
import sys
import time
import mlx.core as mx
from mlx_lm import load

model, tokenizer = load(sys.argv[1], tokenizer_config={"trust_remote_code": False})
lm = model.language_model
letters = [tokenizer.encode(chr(i), add_special_tokens=False) for i in range(65, 91)]
assert all(len(t) == 1 for t in letters)
ids = [t[0] for t in letters]


def rank(batch):
    sequences = [tokenizer.apply_chat_template(
        [{"role": "user", "content": row["prompt"]}], tokenize=True,
        add_generation_prompt=True, enable_thinking=False) for row in batch]
    sizes = [len(s) for s in sequences]
    # Right padding is after the causal position read for each character.
    x = mx.array([s + [0] * (max(sizes) - len(s)) for s in sequences])
    h = lm.model(x)[mx.arange(len(batch)), mx.array(sizes) - 1, :]
    logits = lm.model.embed_tokens.as_linear(h) if lm.args.tie_word_embeddings else lm.lm_head(h)
    scores = logits[:, ids].astype(mx.float32)
    mx.eval(scores)
    return [dict(tokens=n, probs=mx.softmax(row[:sample["count"]]).tolist())
            for n, row, sample in zip(sizes, scores, batch)]


rank([dict(prompt="Choose A or B.", count=2)])
mx.reset_peak_memory()
print(json.dumps({"ready": True}), flush=True)
for line in sys.stdin:
    start = time.monotonic()
    results = rank(json.loads(line))
    print(json.dumps(dict(results=results, serviceMs=(time.monotonic() - start) * 1000,
                          peak=mx.get_peak_memory(), rss=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss)),
          flush=True)
