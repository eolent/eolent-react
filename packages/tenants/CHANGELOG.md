# @eolent/tenants

## 0.1.0-alpha.2

### Patch Changes

- Released together with `Eolent.*` 0.1.0-alpha.2, which fixes the packaging of the `Eolent.Templates` package (the published alpha.1 wrote folders instead of the files `Dockerfile` and `Caddyfile`). A generated web project asks npm for the kit at the version of the tool that made it, so the kit has the same version; the code of this package is unchanged.

## 0.1.0-alpha.1

### Minor Changes

- 00ed2df: New package: the Tenants screens for the people who run the installation, as a frontend module for the shell: the list of tenants (search, state filter), a new tenant with its first administrator, the detail at `/tenants/<id>` with the tenant id and a button that copies it (the identity provider must put it into the tokens of the tenant's people), rename with the version precondition, inviting a further administrator, and suspend (after a question) and reactivate. English and Czech texts. Only a person who holds the host permissions sees any of it.

### Patch Changes

- Updated dependencies [e9ac85a]
- Updated dependencies [308ecf3]
- Updated dependencies [0b2eb74]
- Updated dependencies [3808e18]
- Updated dependencies [268d018]
- Updated dependencies [8fe4adc]
- Updated dependencies [7c115ed]
- Updated dependencies [2426fdd]
- Updated dependencies [06521bf]
- Updated dependencies [722553c]
- Updated dependencies [dda45f8]
- Updated dependencies [1f5880f]
- Updated dependencies [8a55700]
- Updated dependencies [cc2e6cd]
- Updated dependencies [d9bbe03]
- Updated dependencies [cd52f32]
- Updated dependencies [4053db5]
- Updated dependencies [69b49f5]
- Updated dependencies [ff743e0]
- Updated dependencies [124817d]
- Updated dependencies [64bd24d]
- Updated dependencies [0f58ce4]
- Updated dependencies [198b5c2]
- Updated dependencies [b34976b]
- Updated dependencies [2ca183e]
- Updated dependencies [9ad8a1f]
- Updated dependencies [21918d2]
- Updated dependencies [10a69a1]
- Updated dependencies [29c4ca5]
- Updated dependencies [9628e35]
- Updated dependencies [f00a1b7]
- Updated dependencies [b306869]
- Updated dependencies [6a7e35a]
- Updated dependencies [40953cf]
- Updated dependencies [8eea117]
- Updated dependencies [c5db28e]
- Updated dependencies [91297ed]
- Updated dependencies [530b642]
- Updated dependencies [b55e159]
- Updated dependencies [68b3800]
- Updated dependencies [e41016d]
- Updated dependencies [ecf8f78]
  - @eolent/api-client@0.1.0-alpha.1
  - @eolent/ui@0.1.0-alpha.1
  - @eolent/shell@0.1.0-alpha.1
  - @eolent/core@0.1.0-alpha.1
