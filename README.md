# Concert tickets in a WhatsApp-style chat

A demo of booking a concert ticket the way a customer would do it in a chat: pick a concert, pick seats on a 3D map, confirm, and get a ticket with a QR code. All in the browser, in Arabic.

## What it is

- `index.html` and `app.js`: the chat flow, from the first message to the confirmed ticket.
- `seats3d.js`: the seat map, drawn with three.js. `three.min.js` is the library, committed so the page needs no network.
- `qr.js` and `qr-utf8.js`: the QR code on the ticket, generated in the page.
- Everything is client side. There is no server in this repo and nothing is sent anywhere.

## What is simulated

- Every concert, price, seat and booking is invented. No ticketing system is involved and no ticket is real.
- The seat map is a schematic hall, not the venue's actual seating.
- The WhatsApp look is a page that imitates a chat, not the WhatsApp API. No message is sent.

## What it is not

- Not delivered work for the venue, and not affiliated with it. The venue's name is used to make the demo concrete.
- No tests. It is a static page with no build.
- It does not remember anything between reloads, does not take payment, and cannot issue a real ticket.
- `index (2).html` is an unused duplicate of `index.html`, left by a rename. It is not part of the page.

Live page: https://mohamed-oda245.github.io/sakia-tickets/
