import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals'
import nextTypescript from 'eslint-config-next/typescript'
import jsxA11y from 'eslint-plugin-jsx-a11y'

/**
 * ESLint flat config, replacing `.eslintrc.json` driven by `next lint` — which is
 * deprecated in Next.js 15 and gone in 16 (issue #93).
 *
 * `eslint-config-next` 16 ships flat config of its own, so the `FlatCompat` shim
 * this file used to carry is gone — as its own comment said it would be, once
 * that package stopped being eslintrc-shaped. Wrapping the 16 export in
 * `FlatCompat` is not merely redundant, it throws: the flat config contains
 * circular plugin references and the shim serialises it ("Converting circular
 * structure to JSON").
 *
 * Both apps run `eslint . --max-warnings 0`, so every rule here is a gate on the
 * first PR that trips it. Each one below was switched on, counted against the tree,
 * and kept only where the count was zero or where every violation was worth fixing;
 * the ones that found a hundred edits and no defects were left off on purpose.
 * The rule blocks here and in the frontend/backend twin are kept identical; the
 * `ignores` list is not, because each app has its own generated trees.
 */
const config = [
  {
    // `next lint` only ever looked at a few source directories; `eslint .` looks at
    // everything, so the generated and copied trees have to be named. `.stryker-tmp`
    // matters most: a mutation run fills it with copies of the whole source tree.
    ignores: [
      '.next/**',
      '.stryker-tmp/**',
      'reports/**',
      'coverage/**',
      'next-env.d.ts',
      'drizzle/**',
      // Swagger UI's minified bundle, vendored verbatim (issue #146). Linting
      // someone else's build output produces 8000 findings and no information.
      'public/swagger-ui/**',
    ],
  },
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    /*
     * ON, and the thirty files that used to trip it are gone (#418).
     *
     * eslint-config-next 16 ships React's newer hook rules, and this one flagged
     * 29 places across ~25 files — every one the same shape: fetch in an effect,
     * then `setState` with what came back. That was not a defect list, it was the
     * data-fetching pattern this app was written in, and the rule is right that
     * it is no longer the recommended one. Switching it off with a date on it
     * was the honest thing to do in the Next 16 upgrade; leaving it off would
     * not have been.
     *
     * What the migration found on the way is the argument for the rule. Four
     * pages claimed "there are none" about lists they had failed to read (#415),
     * a revoked session met a 500 instead of the login screen (#427), the size
     * grid on the pricing screen opened empty on a product that WAS priced
     * (#473), and the audit log and the catalogue could not be linked, paged or
     * navigated back through at all (#471, #472) — all of it downstream of
     * fetching on mount instead of on the server.
     *
     * Four effects remain, each with a directive naming why: three in OrderForm
     * and one in BudgetModal. They are selection-driven — what to fetch depends
     * on what the user is in the middle of choosing, so there is nothing in the
     * URL for a server component to read.
     */
    rules: { 'react-hooks/set-state-in-effect': 'error' },
  },
  {
    // Type-aware linting, for the four rules below and nothing else. It is what
    // makes them possible at all — without a type checker ESLint cannot tell an
    // ignored Promise from an ignored number.
    //
    // It roughly doubles lint time, and CI runs this on every PR. Measured on an
    // idle machine: `eslint .` was 5.2-6.5s with no type information and 10.9s
    // with the program built and one type-aware rule running. Most of the
    // increase is building the program once, so the fixed toll is what was being
    // decided here — but it is not free per rule either: all 23 type-aware rules
    // that were trialled together came to 18.8s, and the ones left off below are
    // the expensive ones. Four cheap rules were kept.
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: dirname(fileURLToPath(import.meta.url)),
      },
    },
    rules: {
      // The rule that pays for the type checker. A dropped `await` on a database
      // write or a revoke fails silently; `EnvironmentsManager.load` was a live
      // example — its `try` had a `finally` but no `catch`, so an admin-API outage
      // produced an unhandled rejection and a silently empty environments list
      // while every sibling manager showed an error. Deliberate fire-and-forget
      // stays legal, spelled `void f()`.
      "@typescript-eslint/no-floating-promises": "error",
      // `checksVoidReturn.attributes` is off: React genuinely supports
      // `onClick={async () => …}` and turning it on flagged 85 of them, every one
      // a `void` wrapper that would catch nothing. The remaining checks are the
      // ones that hide bugs — an async function in an `if` is always truthy, and
      // an async callback passed where a sync one is expected is never awaited.
      "@typescript-eslint/no-misused-promises": ["error", { "checksVoidReturn": { "attributes": false } }],
      // The inverse mistake: an `await` left behind after a function stops being
      // async reads as if it still suspends. Free here — zero violations — and it
      // costs nothing extra now that the program is built.
      "@typescript-eslint/await-thenable": "error",
      // `defaultEndpoint` in `src/lib/ai/index.ts` switches on `AiProviderType`;
      // adding a provider without a case routes its prompt and API key to the
      // wrong host. `considerDefaultExhaustiveForUnions` keeps the deliberate
      // catch-all `default:` clauses this tree already writes legal — the rule
      // fires on a union switch that has no default at all.
      "@typescript-eslint/switch-exhaustiveness-check": ["error", { "considerDefaultExhaustiveForUnions": true }],
    },
  },
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      // No `varsIgnorePattern`: it was the one hole left in the rule that catches
      // this repo's most frequent CI failure — an import left behind by a move —
      // because renaming the dead import to `_Foo` silenced it. The four names it
      // was actually covering are all `const { drop: _x, ...rest }` omissions, so
      // they moved to `ignoreRestSiblings`, which allows that and nothing else.
      // `argsIgnorePattern` stays: ten parameters exist only to reach the ones
      // after them. `caughtErrors` is pinned rather than left to the default so a
      // future default cannot reopen the `catch (e)`-and-ignore-it case.
      "@typescript-eslint/no-unused-vars": ["error", {"argsIgnorePattern": "^_", "caughtErrors": "all", "ignoreRestSiblings": true}],
      "@typescript-eslint/no-unused-expressions": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/consistent-type-imports": ["error", {"prefer": "type-imports", "fixStyle": "inline-type-imports"}],
      "@typescript-eslint/no-empty-object-type": "error",
      "@typescript-eslint/no-wrapper-object-types": "error",
      // `catch (e)` inside `handleSubmit(e: React.FormEvent)` rebinds `e` to the
      // error for the rest of that block: 26 of these existed in the frontend, and
      // an `e.preventDefault()` reached from one is a runtime crash the compiler
      // accepts. The same shape hid the module-level `t` translation helper behind
      // a local `t` in two components.
      "@typescript-eslint/no-shadow": "error",
      "import/no-anonymous-default-export": "error",
      "jsx-a11y/aria-props": "error",
      "jsx-a11y/aria-proptypes": "error",
      "jsx-a11y/aria-unsupported-elements": "error",
      "jsx-a11y/role-has-required-aria-props": "error",
      "jsx-a11y/role-supports-aria-props": "error",
      "react-hooks/exhaustive-deps": "error",
      "eqeqeq": ["error", "always"],
      "no-var": "error",
      "prefer-const": "error",
      "no-console": ["error", {"allow": ["error", "warn"]}],
      "no-duplicate-imports": "error",
      "object-shorthand": "error",
      "no-useless-rename": "error",
      "no-throw-literal": "error",
      // #136, half one. An empty block is a failure nobody wrote down. A comment
      // inside it satisfies the rule, which is exactly the convention the tree
      // already uses (`catch { /* empty */ }`) — so this asks for the reason, not
      // for a rethrow. Zero violations when switched on.
      "no-empty": ["error", {"allowEmptyCatch": false}],
      // `.catch(() => {})` is deliberately NOT covered here. `no-empty` exempts
      // function bodies so it sails past, and a selector that catches it cannot
      // read comments — so the only way to spell a deliberate drop would be a
      // disable line, which detaches the reason from the code it explains.
      // `silent_catch_is_documented` in policy/hygiene.rego already denies this
      // exact shape and DOES read the comment, so the reason stays inside the
      // braces where the rest of the tree puts it. A rule that would force the
      // opposite convention to the gate next door is worse than no rule.
      // `eslint-config-next` carries no `eslint:recommended`, so these four were
      // simply absent, and TypeScript catches none of them: `noFallthroughCasesInSwitch`
      // is not set in either tsconfig, and the other three are runtime shapes the
      // compiler accepts. All four are already at zero here, so they are a floor,
      // not a cleanup.
      "no-cond-assign": "error",
      "no-fallthrough": "error",
      "no-unsafe-optional-chaining": "error",
      "no-constant-binary-expression": "error"
    },
  },
  {
    // The same block as the frontend's, and for the same reason
    // `eslint_configs_agree` exists: the two files claim their rule blocks are
    // identical, and a reader who checks one has to be able to believe the
    // other. `eslint-config-next` registers the plugin in both apps, so this is
    // the recommended set on the same instance rather than a second one.
    //
    // Inert here — this server has no `.tsx` — which is exactly why it is worth
    // writing: the day somebody adds one, the rules are already on rather than
    // silently absent, and nothing in the meantime reads as parity that is not.
    // Note that `scripts/policy-facts.ts` only reads literal `rules: { … }`
    // blocks, so this spread is outside what `make policy` compares; it is
    // identical by construction instead.
    files: ['**/*.tsx'],
    rules: jsxA11y.flatConfigs.recommended.rules,
  },
  {
    // `jsx-a11y/aria-role` reads a `role` prop as an ARIA attribute wherever it
    // appears, and half this tree's components take a *business* role —
    // `role="root"`, `role="project_manager"` — whose values are not roles. The
    // twelve findings it produced were all that shape and all in test files, so
    // it is switched off there and stays on for the product code, where a `role`
    // attribute IS ARIA and a wrong one is a defect.
    //
    // Present in the backend for the same reason the rest of these blocks are:
    // `eslint_configs_agree` in policy/duplication.rego compares the two flat
    // configs rule for rule, and this server has no JSX for the rule to read —
    // which is exactly why leaving it out here would be invisible until the day
    // somebody adds a `.tsx` to it.
    files: ['**/*.test.tsx', '**/*.test.ts'],
    rules: { 'jsx-a11y/aria-role': 'off' },
  },
]

export default config
