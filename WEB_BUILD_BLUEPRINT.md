# Web Build Blueprint (tham chiếu Flowers & Saints)

Tài liệu này gom toàn bộ phân tích để bạn build web theo hướng: **premium brand + conversion-first**.

## 1) Muc tieu san pham

- Truc quan thuong hieu ro rang (story, tone, visual consistency).
- Luong mua hang ngan: Home -> Collection -> PDP -> Cart -> Checkout.
- Tang CVR (click mua) va AOV (mua them).
- De scale marketing (tracking, SEO, newsletter, social proof).

---

## 2) Site map de build

1. `Home`
2. `Collection` (Danh muc san pham)
3. `PDP` (Product Detail Page)
4. `Cart` (drawer + page)
5. `Checkout` (hoac deep-link checkout neu dung nen tang thuong mai)
6. `Blog/Notes`
7. `Contact + Legal`

---

## 3) Blueprint tung trang

## Home

### Sections uu tien
- Announcement bar (ship/holiday/update).
- Header + primary nav.
- Hero thong diep ngan, manh.
- Product tabs (New Arrivals / Best Sellers).
- Collection CTA (`View all`).
- Social/feed section.
- Blog highlights (3-4 bai moi).
- Trust bar (shipping / return / secure payment).
- Footer (contact, social, legal, newsletter).

### Ket qua mong doi
- User hieu nhanh ban gi.
- User co it nhat 2 diem click vao shopping flow trong 1 viewport dau.

## Collection

### Can co
- Filter + sort panel (drawer/modal tren mobile).
- Tag/category quick links.
- Product grid ro rang.
- CTA tren card: `View` / `Choose options`.
- `Show more` hoac pagination.

### Ket qua mong doi
- User loc duoc hang can mua <= 3 thao tac.
- Khong bi roi flow do qua nhieu dieu huong.

## PDP

### Can co
- Gallery anh/video.
- Bien the: color / size.
- Quantity stepper.
- CTA `Add to cart` ro rang.
- Khung trust (shipping/return/payment).
- Social share.
- Accordion thong tin (description, fit, care).
- Upsell/cross-sell (`Complete the look`).

### Ket qua mong doi
- User day du thong tin de mua ma khong phai roi trang.
- Tang ty le them gio va mua kem.

## Cart

### Cart drawer
- Mo ngay sau `Add to cart`.
- Sua quantity, remove item.
- Hien subtotal + CTA `Checkout`.
- Co `View cart`.

### Cart page (neu co)
- Tong hop item, note, discount, shipping estimate.

---

## 4) Luong chuyen doi chuan

1. Vao `Home`.
2. Click tab san pham hoac `View all`.
3. Vao `Collection`, loc/sort.
4. Vao `PDP`, chon bien the, add to cart.
5. Mo `Cart drawer`.
6. Checkout.

### Diem can do (tracking events)
- `view_home`
- `select_collection`
- `filter_apply`
- `view_product`
- `variant_select`
- `add_to_cart`
- `open_cart`
- `begin_checkout`

---

## 5) Huong dan UI/UX va motion

- Motion ngan, co muc dich (150-250ms).
- Uu tien feedback thao tac (button state, drawer state, tab active).
- Khong lam animation "trinh dien" lam cham mua hang.
- Tonality copy: ngan, tu tin, co chieu sau thuong hieu.

---

## 6) Map vao code hien tai cua ban

### File dang co
- `src/pages/HomePage.tsx`
- `src/components/NavTabs.tsx`
- `src/components/CampaignCard.tsx`

### De xuat tach component
- `src/components/layout/AnnouncementBar.tsx`
- `src/components/layout/Header.tsx`
- `src/components/sections/HeroSection.tsx`
- `src/components/sections/ProductTabsSection.tsx`
- `src/components/product/ProductGrid.tsx`
- `src/components/product/ProductCard.tsx`
- `src/components/sections/TrustBar.tsx`
- `src/components/sections/BlogHighlights.tsx`
- `src/components/layout/Footer.tsx`

### HomePage nen giu vai tro
- Chi dung de compose cac section theo dung thu tu.
- Khong de logic filter/sort/product detail trong `HomePage.tsx`.

---

## 7) Ke hoach build theo sprint (de lam nhanh)

## Sprint 1 - Foundation
- Dung layout shell: header/hero/footer.
- Them nav, announcement bar, trust bar.
- Tao data mock cho san pham.

## Sprint 2 - Shopping flow
- Product tabs + product grid.
- Collection page + filter/sort.
- PDP + variant + add-to-cart.

## Sprint 3 - Conversion polish
- Cart drawer + checkout CTA.
- Upsell/cross-sell.
- Blog highlights + newsletter.
- Tracking events.

## Sprint 4 - Quality
- Responsive polish.
- Performance image/script.
- SEO metadata co ban.
- QA full flow.

---

## 8) Definition of Done (DoD)

- Home -> Collection -> PDP -> Cart -> Checkout chay thong.
- Khong co blocker tren mobile.
- CTA chinh hien thi ro trong viewport dau.
- Tracking events quan trong da ban.
- LCP/CLS o muc chap nhan duoc cho trang Home va PDP.
- Copy va visual thong nhat tone thuong hieu.

---

## 9) Checklist QA truoc khi mo rong

- [ ] Click toan bo nav link khong loi.
- [ ] Filter/sort khong mat state bat thuong.
- [ ] Chon color/size cap nhat dung.
- [ ] Add to cart cap nhat quantity dung.
- [ ] Cart drawer dong/mo on dinh.
- [ ] CTA checkout hoat dong.
- [ ] Footer legal/contact/newsletter day du.
- [ ] Responsive: mobile/tablet/desktop.

---

## 10) Thu tu uu tien neu thieu thoi gian

1. Flow mua hang core (`Collection`, `PDP`, `Cart`).
2. Trust + payment + shipping messaging.
3. Upsell/cross-sell.
4. Blog/social/newsletter.
5. Motion polish.

---

## 11) Ghi chu implementation

- Neu ban muon ra MVP nhanh: uu tien state don gian, API mock, va event tracking som.
- Neu ban muon scale: chuan hoa product schema ngay tu dau (id, slug, variants, inventory, price, comparePrice, badges).
- Tach logic hien thi va logic du lieu de de thay doi backend sau nay.
