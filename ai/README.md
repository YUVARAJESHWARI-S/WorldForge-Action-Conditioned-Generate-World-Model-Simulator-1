# World model (untrained)

```bash
cd ai
python -m venv .venv && .venv/Scripts/activate     # Linux and macOS: source .venv/bin/activate
pip install -r requirements.txt
python -m unittest discover -s tests
python service.py                                  # health only: reports that no weights are loaded
```

To train: record sessions in the simulator (Esc, *Record frames and actions*), then

```bash
python train.py --data ../data/sessions --out checkpoints/world.pt     # --tiny checks the pipeline
python service.py --checkpoint checkpoints/world.pt
```

Expect noise unless you train on a GPU with many hours of recordings.
