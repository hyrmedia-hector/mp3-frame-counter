# Verify a change

1. State the user-visible result before you edit the code. Identify the input that could give a false success.
2. Use [mp3-frames](.agents/skills/mp3-frames/SKILL.md) for parser changes and [verify](.agents/skills/verify/SKILL.md) for HTTP changes.
3. Keep expected results independent of the code under test. Check a new rule against a broken copy. Keep that change out of the product.
4. Run `pnpm run check` and `pnpm run verify`. If a check fails, record the first failing input and the command to repeat it.
5. Give the reviewer the commit, report paths or CI run, results and limits. Identify any checks that did not run. Flag reports with modified inputs.
