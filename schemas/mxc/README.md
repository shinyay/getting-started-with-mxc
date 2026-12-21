# MXC configuration schemas (v1.3.0)

The JSON Schema files in [`1.3.0/`](1.3.0/) are unmodified copies from
[microsoft/mxc](https://github.com/microsoft/mxc) at tag
[`v1.3.0`](https://github.com/microsoft/mxc/tree/v1.3.0/schemas) (commit
`6ed7dd96129b1acce9abcf612a353e5ef93cf20c`). They are used by
`scripts/validate-configs.mjs` to check the MXC requests in this repository.

| File | Upstream path | SHA-256 |
|---|---|---|
| `mxc-config.schema.0.9.0-alpha.json` | [`schemas/stable/mxc-config.schema.0.9.0-alpha.json`](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/stable/mxc-config.schema.0.9.0-alpha.json) | `40fff256ca58027ab99edaf90ca227d25efdb2398c2af18dc51e1b03c5e869f9` |
| `mxc-config.schema.1.0.0.json` | [`schemas/stable/mxc-config.schema.1.0.0.json`](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/stable/mxc-config.schema.1.0.0.json) | `95da7d54402c295aa24f71b61a5a8359724ad0ebca792a61bf481a71f4170211` |
| `mxc-config.schema.1.1.0-alpha.json` | [`schemas/dev/mxc-config.schema.1.1.0-alpha.json`](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/dev/mxc-config.schema.1.1.0-alpha.json) | `1410218cb829ad7eac196094b95add33cbe9c819a8d07bc727e1cb6262d6122e` |

These are the three contracts that MXC v1.3.0 accepts, from `0.9.0-alpha` to `1.1.0-alpha`
([`schema-version.json`](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/schema-version.json#L3-L4)).

They are distributed under the MIT License of microsoft/mxc; see
[`LICENSE.md`](LICENSE.md).

## 日本語

[`1.3.0/`](1.3.0/) の JSON Schema は、[microsoft/mxc](https://github.com/microsoft/mxc)
のタグ `v1.3.0`（コミット `6ed7dd96129b1acce9abcf612a353e5ef93cf20c`）から変更せずに
コピーしたものです。MXC v1.3.0 が受け付ける 3 つの契約（`0.9.0-alpha` から `1.1.0-alpha`
まで）のスキーマで、このリポジトリにある MXC のリクエストを `scripts/validate-configs.mjs`
で検証するために使います。ライセンスは microsoft/mxc の MIT License です
（[`LICENSE.md`](LICENSE.md)）。
