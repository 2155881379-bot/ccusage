# Publishing the Usage UI spec and tickets

`gh` is currently unauthenticated, so everything lives as local files for now. After `gh auth login`, publish in this order. GitHub issue numbers will differ from the local `NN` prefixes; the local order is the dependency order.

All commands run from the repo root and target `2155881379-bot/ccusage` (the repo's only remote).

## 1. Ensure labels exist

```bash
gh label create ready-for-agent --description "Fully specified, ready for an AFK agent" --color 0E8A16 2>/dev/null || true
```

## 2. Create the spec issue

```bash
gh issue create \
  --title "Spec: interactive usage UI (variant D)" \
  --label ready-for-agent \
  --body-file .scratch/usage-ui/spec.md
```

Note the returned issue number as `SPEC` below.

## 3. Create the tickets in order

For each file in numeric order, create the issue, capture its number, and make it a sub-issue of the spec. Each ticket body already contains its local `Blocked by: #NN` references; after all issues exist, rewrite those references to real issue numbers with `blocked-by` edges.

```bash
declare -A NUM
for file in .scratch/usage-ui/issues/*.md; do
  n=$(gh issue create \
    --title "$(sed -n '1s/^# [0-9]*: //p' "$file")" \
    --label ready-for-agent \
    --body-file "$file" | sed -E 's#.*/issues/([0-9]+).*#\1#')
  NN=$(basename "$file" | cut -d- -f1)
  NUM[$NN]=$n
  gh issue edit "$SPEC" --add-sub-issue "$n" 2>/dev/null || \
    gh api --method POST "repos/2155881379-bot/ccusage/issues/${SPEC}/sub_issues" -F sub_issue_id="$n"
done
```

## 4. Add blocking edges

Map each ticket's `Blocked by: #NN` line through `NUM` and add native dependencies. With `gh` 2.94+:

```bash
gh issue edit "${NUM[02]}" --add-blocked-by "${NUM[01]}"
gh issue edit "${NUM[03]}" --add-blocked-by "${NUM[02]}"
gh issue edit "${NUM[04]}" --add-blocked-by "${NUM[03]}"
gh issue edit "${NUM[05]}" --add-blocked-by "${NUM[04]}"
gh issue edit "${NUM[06]}" --add-blocked-by "${NUM[03]},${NUM[04]},${NUM[05]}"
```

Older `gh`, use the REST endpoint with database ids (`gh api repos/2155881379-bot/ccusage/issues/<blocker> --jq .id`):

```bash
block() { gh api --method POST "repos/2155881379-bot/ccusage/issues/$1/dependencies/blocked_by" -F issue_id="$2"; }
```

Where dependencies are unavailable, append `Blocked by: #…` lines to each ticket body instead; the local files already carry them.

## 5. Rewrite local body references (optional)

The created issue bodies still say `#01`–`#06` from the local files. Either add a comment mapping local numbers to issue numbers, or edit each body to the real references before creating. The dependency edges in step 4 are canonical; the body lines are a fallback and a human convenience.
