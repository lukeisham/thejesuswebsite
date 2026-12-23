"""Invented embedder and store results, so classifier tests need no ONNX model."""

import numpy as np


class HashEmbedder:
    """Maps each distinct text to its own unit vector, in first-seen order."""

    dim = 8

    def __init__(self) -> None:
        self._seen: list[str] = []

    def embed(self, text: str) -> np.ndarray:
        if text not in self._seen:
            self._seen.append(text)
        vector = np.zeros(self.dim, dtype=np.float32)
        vector[self._seen.index(text) % self.dim] = 1.0
        return vector

    def embed_batch(self, texts: list[str]) -> np.ndarray:
        return np.array([self.embed(t) for t in texts], dtype=np.float32)


class CentroidOnlyStores:
    """Data and register hits that only the centroid rule accepts.

    Each hit has the query's own embedding (centroid score 1) but a low
    'similarity' (mean-cosine score 0.1, below every threshold), so the label
    shows which rule ran.
    """

    def query_all_batch(self, texts: list[str], k: int = 5,
                        include_embeddings: bool = False) -> list[dict]:
        vector = np.array([1.0, 0.0])
        hit = {"type": "positive", "similarity": 0.1}
        if include_embeddings:
            hit["embedding"] = vector
        results = {"data-bucket": [hit], "register": [hit]}
        if include_embeddings:
            results["_query_embedding"] = vector
        return [dict(results) for _ in texts]
