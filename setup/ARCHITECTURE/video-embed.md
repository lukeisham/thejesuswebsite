# Video embed

Lets the author show a YouTube video inside an article, so that visitors can watch it there and send YouTube nothing until they choose to.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| A paragraph that holds only a video shortcode (`VIDEO_SHORTCODE`) | `element` | The rendered body of an article page |
| A press of the `video-embed__play` button | `user action` | Visitor |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `embedVideos` | `export` | News and blog pages, Collections |
| `frontend/assets/css/components/video-embed.css` | `export` | News and blog records, Collections |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `https://www.youtube-nocookie.com` | `service` | Outside (YouTube) |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-video-embed.test.js` covers rows 1 to 5 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The page policy in `deploy/nginx-http.conf` and in `api/middleware/security-headers.js` allows `https://www.youtube-nocookie.com` in `frame-src` | Deploy and server, Server core | The player is blank in production only, because `dev-proxy.js` sends no policy |
| 2 | `frontend/assets/js/utils/excerpt.js` strips the video shortcode | Public text helpers | List summaries show the raw shortcode |
| 3 | Only blog and collection pages call `embedVideos` | News and blog pages, Collections | Videos appear in content types that are meant to have none |
| 4 | Each page that loads a caller of `embedVideos` links `video-embed.css` | News and blog records | The play box has no size or style |
| 5 | The player sends a referrer, with `strict-origin-when-cross-origin` | Server core | YouTube shows an error in place of the video |
