# Familiar project continuity

Read [the project tracker](docs/roadmap.md) at the start of each user request in this repository.

Before the final response to **every user prompt**, update that file in the same turn.

- Replace **Latest review** with the date, a short summary of the outcome, and the next action. For a question or clarification, record the conclusion even if task status stays unchanged.
- Update affected task rows, priorities, evidence and open decisions. Keep the task IDs stable. Distinguish a proposal, an offline experiment, an implemented change and a verified result.
- Add one dated history line for a meaningful milestone or change of direction. Keep routine check-ins in Latest review only. Preserve the user's edits.
- Record relevant checks and limitations. Keep secrets, raw logs and private conversations out of the tracker. Link to evidence when useful.

If the user asks for read-only work or the file cannot be written, respect that constraint and mention the pending update in the response.

## Testing behavioural changes

Use both stages for future changes that can affect bot behaviour or inference, including architectural optimizations.

1. Run controlled local checks with fixed inputs. Identify Echo as scripted when used.
2. Run paid autonomous Minecraft comparisons with Jev and OpenAI on matched independent world seeds. Use fresh trial histories and stay within the authorized data scope and spending or request limits.

Report each stage separately in the tracker and final response. Compare relevant outcomes, safety, model usage and cost. If a stage cannot run, record what is pending and why. Mark the change verified only after both stages pass.
