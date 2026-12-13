# Classifier model

Records where the classifier's ONNX model comes from, and how to restore the one file that git excludes. Pinning the source and hash keeps every checkout on the same model.

## 1. Provenance

| Field       | Value                                                                 |
|-------------|-----------------------------------------------------------------------|
| Model       | `sentence-transformers/all-MiniLM-L6-v2`                              |
| Task        | feature-extraction (sentence embedding)                               |
| Upstream    | <https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2>       |
| ONNX export | <https://huggingface.co/optimum/all-MiniLM-L6-v2>                     |
| File        | `model.onnx`                                                          |
| Size        | 87 MB (FP32)                                                          |
| SHA-256     | `4a64cee3d4134bbdc86eed96e1a660efec58975417204ecfcf134140edb6e0e2`    |
| Vocab       | `vocab.txt` (226 KB, tracked in git)                                  |

## 2. Why `model.onnx` is the only excluded file

At 87 MB, `model.onnx` is a third-party binary blob. It is fully reproducible
from the upstream Hugging Face Hub sources, so it is not a hand-authored asset.
Committing it would permanently bloat the repository history. The other files
in `classifier/model/`, including `vocab.txt`, are tracked in git.

## 3. Recovery

**Run from:** the repo root, the folder that contains `Wikipedia algorithm/`.

```bash
bash Wikipedia\ algorithm/scripts/fetch-classifier-model.sh
```

This downloads the pinned ONNX export from the Hugging Face Hub and verifies
its SHA-256. If the hash mismatches, the download is discarded and the script
exits with a non-zero status.
