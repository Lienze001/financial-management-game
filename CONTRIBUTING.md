# 参与贡献 · Contributing

欢迎一起改进《Where's My Money?》。玩家反馈、翻译、设计和代码修改都很有帮助。<br>
We welcome playtesting, bug reports, translations, design improvements and focused code contributions.

## 提交问题或建议 · Issues

先查看 [现有 Issues](https://github.com/enzel-create/financial-management-game/issues)，避免重复提交。报告问题时请写清：

- 使用的浏览器、语言和游戏阶段。
- 可以复现的操作步骤，以及预期和实际结果。
- 如涉及资金或计分，提供使用虚构数据的例子。
- 可选截图；请遮住房间码和任何个人信息。

不要上传身份凭据、数据库、真实房间导出、私人课程资料或密钥。

Before opening an issue, check for duplicates. Include your browser, language, game phase, reproduction steps, expected outcome and actual outcome. Use fictional examples and redact room codes and personal information. Never upload credentials, databases, real room exports, private coursework or secrets.

## 开始修改 · Making a change

1. 先讨论较大的机制或界面变更；小修复可直接提交。Discuss large gameplay or interface changes first.
2. Fork 仓库并建立功能分支。Fork the repository and create a focused branch.
3. 按 [README 的本地运行步骤](README.md#run-locally) 启动游戏。Follow the README to run locally.
4. 保持修改范围明确，说明问题、改动后的行为和验证方式。Explain the problem, resulting behavior and validation.
5. 提交 Pull Request，并关联已有 Issue。Open a pull request and link the related issue when applicable.

## 验证 · Validation

按改动范围选择检查；纯文档改动检查链接、文字和 GitHub 渲染即可。<br>
Choose checks relevant to your change. Documentation-only edits need link, text and rendering checks.

```sh
node --test tests/*.mjs
node node_modules/typescript/bin/tsc --noEmit --incremental false
pnpm build
pnpm build:tencent
# With a local development server running; never target production:
node tests/integration/local-api.mjs
node tests/integration/team-access.mjs
node tests/integration/lobby.mjs
```

涉及财务机制时，检查现金、资产、负债和利润是否保持一致；涉及多人操作时，检查权限、重复请求和并发操作。界面修改请附截图，尽量兼顾不同语言和手机屏幕。

For finance changes, verify cash, assets, liabilities and profit remain consistent. For multiplayer changes, check permissions, duplicate requests and concurrency. Include screenshots for UI changes and consider multiple languages and phone screens.

## 协作约定 · Collaboration

请尊重不同经验水平的参与者，围绕具体问题交流。未经讨论不要大规模重排文件或替换游戏规则。

Be respectful and keep discussion focused on the change. Avoid unrelated formatting churn and unannounced rewrites of game mechanics.

当前源码权利说明见 [README · Source rights](README.md#source-rights)，第三方许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。本指南不更改这些条款，也不要求转让版权。只提交你有权提交的材料。

See the existing source-rights statement and third-party notices. This guide does not change those terms or require copyright assignment. Submit only material you have the right to contribute.
