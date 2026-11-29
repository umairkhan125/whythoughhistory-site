# Why Though History

Static website for the Why Though History channel (weird-history doodle shorts for viewers in the UK and the USA). TikTok: [@whythoughhistory](https://www.tiktok.com/@whythoughhistory). YouTube: [@whythoughhistorytv](https://www.youtube.com/@whythoughhistorytv).

The site also describes **Muse Uploader**, an internal tool the channel owner uses to log in with TikTok and publish our own finished videos. It is plain HTML and CSS, with no build step, and is meant to be served by GitHub Pages from the root of `main`.

Live site, after merge to `main`: <https://umairkhan125.github.io/whythoughhistory-site/>

## Pages

| File | Live URL |
| --- | --- |
| `index.html` | https://umairkhan125.github.io/whythoughhistory-site/ |
| `terms.html` | https://umairkhan125.github.io/whythoughhistory-site/terms.html |
| `privacy.html` | https://umairkhan125.github.io/whythoughhistory-site/privacy.html |
| `tiktok.html` | https://umairkhan125.github.io/whythoughhistory-site/tiktok.html |
| `callback.html` | https://umairkhan125.github.io/whythoughhistory-site/callback.html |

Links between pages are relative (`terms.html`, `privacy.html`, and so on) so they work on the project site path.

## Redirect URI

Register this exact URI on the TikTok app **Muse Uploader** (Login Kit for Web). It is static, `https`, and has no query string or fragment:

```
https://umairkhan125.github.io/whythoughhistory-site/callback.html
```

## Login Kit

`tiktok.html` sends the browser to TikTok Login Kit for Web:

```
https://www.tiktok.com/v2/auth/authorize/
```

The query string is `application/x-www-form-urlencoded` and includes:

- `client_key` = `awmutl3stcfre1hh` (public production key). Open `tiktok.html?env=sandbox` to use the public sandbox key `sbawi8pbim5nlt2tn1` instead. The page shows a Sandbox mode label in that case. The chosen environment is saved in `sessionStorage` under `whythough_tiktok_oauth_env`, and the callback page shows that environment and its public client key.
- `response_type` = `code`
- `scope` = `user.info.basic,video.upload,video.publish`
- `redirect_uri` = the redirect URI above
- `state` = a random unreserved string saved in `sessionStorage` for this tab
- `code_challenge` = lowercase hex SHA-256 of the code verifier
- `code_challenge_method` = `S256`

TikTok's Login Kit for Web requires `client_key`, `response_type`, `scope`, `redirect_uri`, and `state`. PKCE is included because Muse Uploader keeps the verifier on the owner's machine. TikTok's `S256` is the hex SHA-256 of the verifier, not the base64url form from RFC 7636. The verifier is 64 characters from the unreserved set, created with Web Crypto (`crypto.getRandomValues` and `crypto.subtle.digest`), and saved in `sessionStorage` under `whythough_tiktok_code_verifier`. State is saved under `whythough_tiktok_oauth_state`. Sandbox review demos use the same redirect URI, scopes, and PKCE, and only the public client key changes.

`callback.html` compares the returned `state` with the saved value. On a match it shows the authorization code and the code verifier, with the line "Connected to TikTok, return to Muse Uploader to finish." The owner's local script uses those two values to exchange the code for a token. If TikTok sends `error` and `error_description`, those are shown instead. A state mismatch hides the code.

No client secret is in this repository. Do not add one.

## Fonts

Patrick Hand and Nunito are included as WOFF2 files under `fonts/`. Both are SIL Open Font License; the license texts are beside the files. The site does not load fonts, scripts, or analytics from anywhere else, and it does not set cookies.
