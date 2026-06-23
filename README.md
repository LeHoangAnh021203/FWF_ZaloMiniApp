# FaceWashFox Rewards - Zalo Mini App MVP

## Stack
- React + TypeScript + Vite
- `zmp-sdk` for Zalo Mini App APIs
- Mobile-first UI
- Backend API integration

## Folder structure
- `src/pages`: Home + My Vouchers pages
- `src/components`: Reusable UI blocks
- `src/services`: Zalo SDK + API clients
- `src/hooks`: user state and data flow hooks
- `src/types`: shared TypeScript models

## Required env
Copy `.env.example` to `.env` and set:
- `VITE_API_BASE_URL`
- `VITE_ZALO_OA_ID`

## Run locally
```bash
npm install
npm run dev
```

## Implemented feature flow
1. Home page shows FaceWashFox branding + campaign info + CTA.
2. Fetch Zalo user via `getUserInfo()`.
3. If user not followed OA: show follow button and call `followOA()`.
4. Refresh user info after follow success.
5. If `followedOA === true`: allow claim voucher via `POST /vouchers/claim-follow-oa`.
6. My Vouchers page loads vouchers from `GET /vouchers/my-vouchers`.
7. Error states mapped: follow rejected, already claimed, campaign expired, out of stock.

## Notes
- This MVP assumes backend returns JSON including `code` and `message` when errors occur.
- In Zalo production runtime, APIs from `zmp-sdk/apis` should be available inside Mini App context.
