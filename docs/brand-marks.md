# Marks of the assistants

The workbench shows a small mark next to the name of the assistant of the host, for example on the
button **Ask Copilot**. This document gives the source of each mark, the terms of its owner and how the
workbench obeys them. Read it before you change a mark or add a host.

The code of the marks is `IconAssistant` in `packages/workbench/src/components/icons.tsx`. The build of
each host sets `chatHost.icon` (`packages/workbench/src/chat-name.ts`, `packages/host-chat/build.mjs`).

| Host | Mark | Source | Owner's terms |
| --- | --- | --- | --- |
| GitHub Copilot app (canvas) | Copilot icon of GitHub | Octicons `copilot-16`, [@primer/octicons](https://www.npmjs.com/package/@primer/octicons) 19.43.0, MIT | [GitHub logo guidelines](https://brand.github.com/foundations/logo), [Copilot brand](https://brand.github.com/brand-identity/copilot) |
| ChatGPT and Codex desktop | OpenAI Blossom | `OAI_OpenAI-Blossom_Black.svg` and `_White.svg` in [openai-logos.zip](https://cdn.openai.com/brand/openai-logos.zip), from [openai.com/brand](https://openai.com/brand/) | [OpenAI design guidelines and usage terms](https://openai.com/brand/#usage-terms) |
| Claude desktop | Neutral chat mark (no Claude mark) | Our own drawing | [Anthropic trademark guidelines](https://www.anthropic.com/legal/trademark-guidelines) |
| Desktop app, no assistant | Neutral chat mark | Our own drawing | - |

Terms read on 2026-12-08.

## GitHub Copilot

- The mark is GitHub's own Octicon for Copilot. GitHub uses it for Copilot in its product. The path data
  is copied without change. The icon takes the colour of the text, as Octicons do in GitHub's product.
- Since 2025, Copilot has no stand-alone logo that shows the Copilot icon. The Copilot mascot head was
  retired in 2026. So do not use the old Copilot logo or mascot art. The Octicon is a product icon, not
  that logo.
- GitHub lets others "use a permitted GitHub logo to inform others that your project integrates with
  GitHub", less prominently than their own name. Do not use a GitHub mark as the logo of this project,
  and do not suggest that GitHub makes or endorses it.

## ChatGPT (OpenAI)

OpenAI gives a limited permission to use its marks when the use follows its design guidelines. The
workbench obeys these rules:

- **Only where it relates to OpenAI.** The Blossom is only on the controls that send a request to
  ChatGPT, and only in the ChatGPT host.
- **Exactly as supplied.** The path data and the box of 716 units are those of the supplied SVG files.
  The box keeps the clear space round the mark. Do not crop the box, add effects or add elements.
- **No colours.** The Blossom is black in the light theme and white in the dark theme. It does not take
  the colour of the button (`copilot.css`).
- **Less prominent than our own name.** The Blossom is a small mark next to the words "Ask ChatGPT".
  Do not use it in the name, logo, icon or description of DMN Workbench or of its plugins.
- **No endorsement.** Say "for ChatGPT" or "works in ChatGPT". Do not say "partnered with" or "built with
  OpenAI".
- **Acknowledge the owner.** The web page and this document say that the marks belong to OpenAI.
- OpenAI can end the permission at any time. Then go back to the neutral chat mark.
  Questions: partnercomms@openai.com.

## Claude (Anthropic)

Anthropic's trademark guidelines say: "You may only use our trademarks as specifically permitted by us and
only in materials we approve beforehand." The Anthropic Software Directory Terms also give no right to use
Anthropic's marks. So the Claude host shows the neutral chat mark next to the name "Claude". Do not draw a
mark that looks like the Claude mark.

If Anthropic gives written approval, add the Claude mark here, with the files and the rules that Anthropic
supplies.

## Trademarks

GitHub and GitHub Copilot are trademarks of GitHub, Inc. OpenAI, ChatGPT, Codex and the OpenAI logo are
trademarks of OpenAI. Claude and Anthropic are trademarks of Anthropic, PBC. DMN Workbench is not a
product of these companies, and they do not endorse it.
