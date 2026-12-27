# Node toolchain rules

- Keep npm packages in `package.json`; do not add project dependencies to the mixin.
- If `package-lock.json` is missing, run `npm install` and commit the generated lockfile. Otherwise, use `npm ci` for clean installs.
- After dependency changes, check the package `engines` requirements and run the project build.
- Edit `.sbx/node/` only for a new Node major, OS package, or network host, and explain the reason.
- A change to this mixin cannot be applied to an existing sandbox. Ask the user to create a new sandbox with the updated kit.
- This kit uses format v3. Do not use v2 `spec.yaml` examples.
