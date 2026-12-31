---
"@eolent/core": patch
---

`createOidcSession` no longer loses a session that has a good refresh token: it renews when the page is loaded or a token is asked for after the access token expired (a reload, a computer that slept), and when a token is asked for in its last 30 seconds (an application that asks often could keep the timer of the library from firing). Only one renewal runs at a time, and a refresh token the provider refused is not sent again (it was retried about once a second until the token expired).
