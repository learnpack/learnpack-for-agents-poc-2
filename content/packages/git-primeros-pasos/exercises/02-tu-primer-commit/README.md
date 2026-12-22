# 02 Your first commit

Making a commit has two steps: choosing which changes go in, and saving the snapshot.

```bash
git add shipments.py
git commit -m "Calculate the total weight of each shipment"
```

- `git add` puts the file in the **staging area**: the list of what will go into the next commit.
- `git commit -m` saves the snapshot with its message.
- `git status` shows you, at any time, what changed and what is staged.

## A good message

The message is for whoever reads the history six months from now, who is often you. Compare:

- "changes"
- "Calculate the total weight of each shipment"

The second one says what the change does. That way, when something fails, you quickly find where it started.
