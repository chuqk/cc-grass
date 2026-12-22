---
id: D-2026-007
status: accepted
scope: repo
applies_to: .github/workflows/publish.yml、npm への公開手順、v* タグの push
triggers:
  - npm に新しい版を出すとき
  - v* タグを作る・push するとき
  - publish.yml の名前や中身を変えるとき
  - npm の公開が認証で失敗したとき
watch: []
supersedes: null
decided_at: 2026-12-22
decided_by: ちゅっく (版ごとの承認は手間なので置かない、会話の中で完結させる)
source_session: cc-grass 2026-12-22 (0.4.1 の公開)
summary: npm への公開は鍵を持たず、v* タグの push を受けた GitHub の publish.yml が行う (trusted publishing)。版ごとに npm の画面で承認する方式は採らない。v* タグの push は取り消せない公開なので、本人の ok の後にだけ行う。
---

# npm への公開は GitHub からタグで行い、版ごとの承認は挟まない

## Context

これまでは本人が作った npm の鍵を `~/.npmrc` に置き、母艦から `npm publish` していた。鍵は約 30 日で切れ、
2026-12-22 の 0.4.1 でも切れていて止まった。鍵による直接公開は 2027 年 1 月に npm が廃止する
(docs.npmjs.com/about-access-tokens)。アカウントの二段階認証はパスキーだけで、手元の npm からは通せない。

## Decision

1. npm 側に「chuqk/cc-grass の publish.yml からの公開だけ受け付ける」登録を置く (本人が 2026-12-22 に登録。`npm publish` 許可・`npm dist-tag` なし)。
2. 手順は `npm version patch && git push --follow-tags`。タグを受けた publish.yml が試験・荷造り・公開まで行う。
3. 仕事は 2 つに分ける。外部の開発用部品を動かす pack には公開の権限を渡さず、publish だけが持つ。
4. 公開の合図は会話での本人の ok。**v* タグの push がそのまま公開になる**ので、ok の前にタグを push しない。

## Rejected alternatives and why

- **鍵を作り直して続ける**: 30 日ごとに同じ手間が要り、来月には使えなくなる
- **公開待ちに置き、本人が npm の画面で承認する (staged publishing)**: npm の推奨で、GitHub を取られても偽の版が出ない。
  ただし版ごとにパスキーの承認が要る。本人が手間を理由に採らなかった

## Consequences

- 鍵の期限切れで止まらない。npm のページには、どのコミットから作ったかの証明が付く
- このリポに push できる者 (と母艦のエージェント) は、タグを push するだけで npm に公開できる
- 公開の途中で失敗したら、直して同じ実行をやり直せる。すでに出た版は消せないので、直す時は次の版を出す
- publish.yml の名前を変えると npm 側の登録と合わなくなり、公開できなくなる

## Revisit when

- 本人以外がこのリポに push できるようになったとき (staged publishing に切り替える)
- 意図しない版が出たとき
