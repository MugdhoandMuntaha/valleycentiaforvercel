import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isProfileRouteActive } from '../src/components/header/profileMenuUtils.ts';
import { isNavHrefActive } from '../src/components/header/mobileMenuUtils.ts';
import { parseLabelOption, validateAndCleanLabel } from '../src/components/account/addressUtils.ts';

describe('Customer Account Area Redesign — Sidebar, Routes, & Security', () => {
    const layoutPath = path.join(process.cwd(), 'src/app/account/AccountLayoutClient.tsx');
    const profilePagePath = path.join(process.cwd(), 'src/app/account/profile/page.tsx');
    const ordersPagePath = path.join(process.cwd(), 'src/app/account/orders/page.tsx');
    const orderDetailPath = path.join(process.cwd(), 'src/app/account/orders/[id]/page.tsx');
    const addressesPagePath = path.join(process.cwd(), 'src/app/account/addresses/page.tsx');
    const wishlistPagePath = path.join(process.cwd(), 'src/app/account/wishlist/page.tsx');
    const paymentsPagePath = path.join(process.cwd(), 'src/app/account/payments/page.tsx');
    const hubPagePath = path.join(process.cwd(), 'src/app/account/page.tsx');
    const legacyRedirectPath = path.join(process.cwd(), 'src/app/profile/page.tsx');

    it('verifies all redesigned account route files exist', () => {
        assert.ok(fs.existsSync(layoutPath), 'AccountLayoutClient.tsx must exist');
        assert.ok(fs.existsSync(profilePagePath), '/account/profile/page.tsx must exist');
        assert.ok(fs.existsSync(ordersPagePath), '/account/orders/page.tsx must exist');
        assert.ok(fs.existsSync(orderDetailPath), '/account/orders/[id]/page.tsx must exist');
        assert.ok(fs.existsSync(addressesPagePath), '/account/addresses/page.tsx must exist');
        assert.ok(fs.existsSync(wishlistPagePath), '/account/wishlist/page.tsx must exist');
        assert.ok(fs.existsSync(paymentsPagePath), '/account/payments/page.tsx must exist');
        assert.ok(fs.existsSync(hubPagePath), '/account/page.tsx hub must exist');
        assert.ok(fs.existsSync(legacyRedirectPath), 'Legacy /profile redirect must exist');
    });

    it('verifies AccountLayoutClient renders RewardsCard and sidebar navigation with badges and removes old hero & stat cards', () => {
        const layoutContent = fs.readFileSync(layoutPath, 'utf8');

        // Check for account routes
        assert.ok(layoutContent.includes('/account/profile'), 'Must link to /account/profile');
        assert.ok(layoutContent.includes('/account/orders'), 'Must link to /account/orders');
        assert.ok(layoutContent.includes('/account/rewards'), 'Must link to /account/rewards');
        assert.ok(layoutContent.includes('/account/wishlist'), 'Must link to /account/wishlist');
        assert.ok(layoutContent.includes('/account/addresses'), 'Must link to /account/addresses');
        assert.ok(layoutContent.includes('/account/payments'), 'Must link to /account/payments');

        // Verify RewardsCard is rendered
        assert.ok(layoutContent.includes('<RewardsCard'), 'Must render RewardsCard');

        // Verify old black header band (.account-hero) and old stat cards (.account-stat-card) are completely removed
        assert.ok(!layoutContent.includes('className="account-hero"'), 'Old account-hero banner must be removed');
        assert.ok(!layoutContent.includes('account-stat-card'), 'Old stat cards must be removed');
        assert.ok(!layoutContent.includes("'In Cart'"), 'In Cart stat card must be removed');

        // Verify badge dynamic binding for wishlist and orders
        assert.ok(layoutContent.includes('badgeCount: orderCount'), 'Orders badge must be bound to orderCount');
        assert.ok(layoutContent.includes('wishlistCount > 0 ? wishlistCount : undefined'), 'Wishlist badge should only show when wishlistCount > 0');

        // Sticky sidebar (~280px)
        assert.ok(layoutContent.includes('280px'), 'Sidebar width should be 280px');
        assert.ok(layoutContent.includes('sticky'), 'Sidebar should be sticky on desktop');

        // Destructive sign out button
        assert.ok(layoutContent.includes('account-signout-btn'), 'Must have signout button class');
        assert.ok(layoutContent.includes('#ef4444'), 'Must use red accent for signout');
    });

    it('verifies active sidebar menu item uses white text on black background with zero yellow', () => {
        const layoutContent = fs.readFileSync(layoutPath, 'utf8');

        // Verify scoped CSS tokens
        assert.ok(layoutContent.includes('--account-nav-active-bg: #1a1a1a;'));
        assert.ok(layoutContent.includes('--account-nav-active-text: #ffffff;'));
        assert.ok(layoutContent.includes('--account-nav-active-badge-bg: #ffffff;'));
        assert.ok(layoutContent.includes('--account-nav-active-badge-text: #111111;'));

        // Verify active item styling references the white tokens
        assert.ok(layoutContent.includes("isActive ? 'var(--account-nav-active-text, #ffffff)' : '#333333'"));
        assert.ok(layoutContent.includes("color={isActive ? 'var(--account-nav-active-text, #ffffff)' : '#666666'}"));
        assert.ok(layoutContent.includes("background: isActive ? 'var(--account-nav-active-badge-bg, #ffffff)' : '#f0f0f0'"));
        assert.ok(layoutContent.includes("color: isActive ? 'var(--account-nav-active-badge-text, #111111)' : '#555555'"));

        // Verify focus-visible has high-contrast white ring for active items
        assert.ok(layoutContent.includes('.account-nav-link[aria-current="page"]:focus-visible'));
        assert.ok(layoutContent.includes('0 0 0 4px #ffffff !important'));
    });

    it('verifies /account hub redirects to /account/profile on desktop and displays mobile hub cards', () => {
        const hubContent = fs.readFileSync(hubPagePath, 'utf8');
        assert.ok(hubContent.includes("router.replace('/account/profile')"), 'Desktop must replace route to /account/profile');
        assert.ok(hubContent.includes('/account/profile'));
        assert.ok(hubContent.includes('/account/orders'));
        assert.ok(hubContent.includes('/account/wishlist'));
        assert.ok(hubContent.includes('/account/addresses'));
        assert.ok(hubContent.includes('/account/payments'));
    });

    it('verifies legacy /profile route redirects seamlessly to mapped /account URLs', () => {
        const legacyContent = fs.readFileSync(legacyRedirectPath, 'utf8');
        assert.ok(legacyContent.includes("destination = '/account/orders'"));
        assert.ok(legacyContent.includes("destination = '/account/wishlist'"));
        assert.ok(legacyContent.includes("destination = '/account/addresses'"));
        assert.ok(legacyContent.includes("destination = '/account/profile'"));
        assert.ok(legacyContent.includes('router.replace(destination)'));
    });

    it('verifies isProfileRouteActive identifies all account and profile subpaths', () => {
        assert.equal(isProfileRouteActive('/profile'), true);
        assert.equal(isProfileRouteActive('/account'), true);
        assert.equal(isProfileRouteActive('/account/profile'), true);
        assert.equal(isProfileRouteActive('/account/orders'), true);
        assert.equal(isProfileRouteActive('/account/addresses'), true);
        assert.equal(isProfileRouteActive('/account/wishlist'), true);
        assert.equal(isProfileRouteActive('/account/payments'), true);
        assert.equal(isProfileRouteActive('/products'), false);
    });

    it('verifies mobile menu link active state recognizes account paths', () => {
        assert.equal(isNavHrefActive('/account', '/account'), true);
        assert.equal(isNavHrefActive('/account', '/account/profile'), true);
        assert.equal(isNavHrefActive('/account/orders', '/account/orders'), true);
        assert.equal(isNavHrefActive('/account/orders', '/account/orders/ORD-12345'), true);
        assert.equal(isNavHrefActive('/account/wishlist', '/account/wishlist'), true);
    });

    it('verifies address management integrates with useOverlayHistory for modal back-button safety', () => {
        const addressContent = fs.readFileSync(addressesPagePath, 'utf8');
        assert.ok(addressContent.includes('useOverlayHistory'), 'Addresses must use useOverlayHistory');
        assert.ok(addressContent.includes('profile-address-form-modal'), 'Must register profile-address-form-modal overlay ID');
        assert.ok(addressContent.includes('profile-address-delete-dialog'), 'Must register profile-address-delete-dialog overlay ID');
    });

    it('verifies orders tracking page includes the full delivery timeline stepper', () => {
        const orderDetailContent = fs.readFileSync(orderDetailPath, 'utf8');
        const timelineContent = fs.readFileSync(
            path.join(process.cwd(), 'src/components/account/DeliveryTimeline.tsx'),
            'utf8'
        );
        const timelineUtilsContent = fs.readFileSync(
            path.join(process.cwd(), 'src/components/account/deliveryTimelineUtils.ts'),
            'utf8'
        );
        const combined = `${orderDetailContent}\n${timelineContent}\n${timelineUtilsContent}`;
        assert.ok(orderDetailContent.includes('<DeliveryTimeline'));
        assert.ok(combined.includes('Order Placed'));
        assert.ok(combined.includes('Pending'));
        assert.ok(combined.includes('Confirmed'));
        assert.ok(combined.includes('Cancelled'));
        assert.ok(combined.includes('Processing'));
        assert.ok(combined.includes('Shipped'));
        assert.ok(combined.includes('In Transit'));
        assert.ok(combined.includes('Delivered'));
        assert.ok(combined.includes('Courier'));
        assert.ok(combined.includes('Tracking'));
    });

    it('verifies digital payments page displays real transaction records with status badges', () => {
        const paymentsContent = fs.readFileSync(paymentsPagePath, 'utf8');
        assert.ok(paymentsContent.includes('transaction_id') || paymentsContent.includes('Transaction Ref'));
        assert.ok(paymentsContent.includes('bKash') || paymentsContent.includes('SSLCommerz') || paymentsContent.includes('gateway'));
        assert.ok(paymentsContent.includes('payment_status') || paymentsContent.includes('Status'));
    });

    it('verifies sidebar active menu item uses white text, white icon, and white badge on black background', () => {
        const layoutContent = fs.readFileSync(layoutPath, 'utf8');
        // Scoped CSS variables inside .account-sidebar
        assert.ok(layoutContent.includes('--account-nav-active-bg: #1a1a1a;'), 'Active background token must be #1a1a1a');
        assert.ok(layoutContent.includes('--account-nav-active-text: #ffffff;'), 'Active text token must be #ffffff');
        assert.ok(layoutContent.includes('--account-nav-active-badge-bg: #ffffff;'), 'Active badge background token must be #ffffff');
        assert.ok(layoutContent.includes('--account-nav-active-badge-text: #111111;'), 'Active badge text token must be #111111');

        // Scoped CSS variables applied on active nav link
        assert.ok(layoutContent.includes("var(--account-nav-active-text, #ffffff)"), 'Active link and icon must use active text token');
        assert.ok(layoutContent.includes("var(--account-nav-active-badge-bg, #ffffff)"), 'Active badge must use active badge background token');
        assert.ok(layoutContent.includes("var(--account-nav-active-badge-text, #111111)"), 'Active badge must use active badge text token');

        // Active hover and focus states
        assert.ok(layoutContent.includes('.account-nav-link[aria-current="page"]:hover'), 'Must define active item hover rule');
        assert.ok(layoutContent.includes('.account-nav-link[aria-current="page"]:focus-visible'), 'Must define active item focus ring');
    });

    it('verifies simplified order cards show only thumbnail, order number, and See Details button', () => {
        const ordersContent = fs.readFileSync(ordersPagePath, 'utf8');

        // Required elements
        assert.ok(ordersContent.includes('account-order-card'), 'Must contain account-order-card class');
        assert.ok(ordersContent.includes('account-order-thumb'), 'Must contain thumbnail container');
        assert.ok(ordersContent.includes('order.order_number'), 'Must display order number');
        assert.ok(ordersContent.includes('See Details'), 'Button text must be See Details');
        assert.ok(ordersContent.includes('ArrowUpRight'), 'Button must include small arrow icon');
        assert.ok(ordersContent.includes('account-order-details-btn'), 'Must contain account-order-details-btn class');

        // Scoped color tokens
        assert.ok(ordersContent.includes('--order-card-btn-bg: #1a1a1a;'), 'Card button background token must be #1a1a1a');
        assert.ok(ordersContent.includes('--order-card-btn-text: #ffffff;'), 'Card button text token must be #ffffff');
        assert.ok(ordersContent.includes('--order-card-btn-hover-bg: #2a2a2a;'), 'Card button hover token must be #2a2a2a');

        // Accessibility & interaction
        assert.ok(ordersContent.includes('aria-label={`See details for order #${order.order_number}`}'), 'Must provide accessible aria-label');
        assert.ok(ordersContent.includes('minHeight: \'44px\'') || ordersContent.includes('min-height: 44px'), 'Button must meet 44px mobile touch target');
        assert.ok(ordersContent.includes('selectable'), 'Order number must have selectable class');

        // Removed dead elements (must NOT exist in the card)
        assert.ok(!ordersContent.includes('Total Amount'), 'Must not contain Total Amount block');
        assert.ok(!ordersContent.includes('getStatusStyle'), 'Must not contain getStatusStyle');
        assert.ok(!ordersContent.includes('Track Order'), 'Must not contain legacy Track Order text');
        assert.ok(!ordersContent.includes('+more item'), 'Must not contain +N more items');

        // Skeleton matches new geometry
        assert.ok(ordersContent.includes('shimmer') && ordersContent.includes('width: 52'), 'Skeleton must match thumbnail');
    });

    it('verifies page heading blocks (title & subtitle) are removed and preserved as sr-only h1 across account sections', () => {
        const headingComponentPath = path.join(process.cwd(), 'src/components/account/AccountPageHeading.tsx');
        assert.ok(fs.existsSync(headingComponentPath), 'AccountPageHeading.tsx component must exist');

        const headingComponentContent = fs.readFileSync(headingComponentPath, 'utf8');
        assert.ok(headingComponentContent.includes('className="sr-only"'), 'Must render h1 with sr-only class');
        assert.ok(headingComponentContent.includes('<h1'), 'Must render semantic h1 tag');
        assert.ok(!headingComponentContent.includes('display: none'), 'Must not use display: none');

        // Check Profile & Security page
        const profileContent = fs.readFileSync(profilePagePath, 'utf8');
        assert.ok(profileContent.includes('<AccountPageHeading title="Profile & Authentication" />'));
        assert.ok(!profileContent.includes('Manage your personal account details'));

        // Check Orders & Tracking page
        const ordersContent = fs.readFileSync(ordersPagePath, 'utf8');
        assert.ok(ordersContent.includes('<AccountPageHeading title="Orders & Tracking" />'));
        assert.ok(!ordersContent.includes('Track shipments, view detailed invoice summaries'));

        // Check Wishlist page
        const wishlistContent = fs.readFileSync(wishlistPagePath, 'utf8');
        assert.ok(wishlistContent.includes('<AccountPageHeading'));
        assert.ok(!wishlistContent.includes('Keep track of beauty essentials'));

        // Check Addresses page
        const addressesContent = fs.readFileSync(addressesPagePath, 'utf8');
        assert.ok(addressesContent.includes('<AccountPageHeading title="Saved Addresses" />'));
        assert.ok(!addressesContent.includes('Manage your delivery destinations'));

        // Check Payments page
        const paymentsContent = fs.readFileSync(paymentsPagePath, 'utf8');
        assert.ok(paymentsContent.includes('<AccountPageHeading title="Digital Payment Transactions" />'));
        assert.ok(!paymentsContent.includes('Detailed records of your online payments'));

        // Check Order Detail page
        const orderDetailContent = fs.readFileSync(orderDetailPath, 'utf8');
        assert.ok(orderDetailContent.includes('<AccountPageHeading'));
        assert.ok(!orderDetailContent.includes('Placed on '));
    });

    it('verifies change password form pairs with hidden username and search inputs opt out of autofill', () => {
        const profileContent = fs.readFileSync(profilePagePath, 'utf8');

        // Change Password form pairing
        assert.ok(profileContent.includes('name="username"'), 'Must have username input');
        assert.ok(profileContent.includes('autoComplete="username"'), 'Username input must have autocomplete="username"');
        assert.ok(profileContent.includes('readOnly'), 'Username input must be readOnly');
        assert.ok(profileContent.includes('tabIndex={-1}'), 'Username input must have tabIndex={-1}');
        assert.ok(profileContent.includes('aria-hidden="true"'), 'Username input must have aria-hidden="true"');
        assert.ok(profileContent.includes('className="sr-only"'), 'Username input must be visually hidden via sr-only');
        assert.ok(profileContent.includes('autoComplete="new-password"'), 'Password inputs must have autocomplete="new-password"');
        assert.ok(profileContent.includes('JSON.stringify({ password: newPassword })'), 'Password update API payload must not submit username field');

        // Desktop SearchBar immunity
        const searchBarPath = path.join(process.cwd(), 'src/components/header/SearchBar.tsx');
        const searchBarContent = fs.readFileSync(searchBarPath, 'utf8');
        assert.ok(searchBarContent.includes('type="search"'), 'Search input must be type="search"');
        assert.ok(searchBarContent.includes('name="q"'), 'Search input must have name="q"');
        assert.ok(searchBarContent.includes('autoComplete="off"'), 'Search input must have autocomplete="off"');
        assert.ok(searchBarContent.includes('data-lpignore="true"'), 'Search input must have data-lpignore="true"');
        assert.ok(searchBarContent.includes('data-1p-ignore="true"'), 'Search input must have data-1p-ignore="true"');
        assert.ok(searchBarContent.includes('data-bwignore="true"'), 'Search input must have data-bwignore="true"');
        assert.ok(searchBarContent.includes('data-form-type="other"'), 'Search input must have data-form-type="other"');
        assert.ok(searchBarContent.includes('role="search"'), 'Search form must have role="search"');

        // Mobile SearchBar immunity
        const mobileSearchPath = path.join(process.cwd(), 'src/components/header/MobileSearchBar.tsx');
        const mobileSearchContent = fs.readFileSync(mobileSearchPath, 'utf8');
        assert.ok(mobileSearchContent.includes('type="search"'), 'Mobile search must be type="search"');
        assert.ok(mobileSearchContent.includes('autoComplete="off"'), 'Mobile search must have autocomplete="off"');
        assert.ok(mobileSearchContent.includes('data-lpignore="true"'), 'Mobile search must have password manager opt-out');

        // Mobile Menu Drawer search immunity
        const mobileMenuPath = path.join(process.cwd(), 'src/components/header/MobileMenu.tsx');
        const mobileMenuContent = fs.readFileSync(mobileMenuPath, 'utf8');
        assert.ok(mobileMenuContent.includes('type="search"'), 'Drawer search must be type="search"');
        assert.ok(mobileMenuContent.includes('autoComplete="off"'), 'Drawer search must have autocomplete="off"');
    });

    it('verifies empty-state buttons across the account area have pure white text, zero yellow, and single-line layout', () => {
        const globalsPath = path.join(process.cwd(), 'src/app/globals.css');
        const globalsContent = fs.readFileSync(globalsPath, 'utf8');

        // Scoped empty state button CSS rules in globals.css
        assert.ok(globalsContent.includes('.account-empty-btn'), 'Must define .account-empty-btn');
        assert.ok(globalsContent.includes('--empty-btn-text: #ffffff;'), 'Must define scoped pure white button text token');
        assert.ok(globalsContent.includes('--empty-btn-bg: #1a1a1a;'), 'Must define dark button background');
        assert.ok(globalsContent.includes('min-height: 44px;'), 'Must have min-height 44px for mobile touch targets');
        assert.ok(globalsContent.includes('display: inline-flex;'), 'Must use inline-flex');
        assert.ok(globalsContent.includes('white-space: nowrap;'), 'Must have white-space nowrap to prevent line breaks');

        // Saved Addresses empty state button
        const addressesContent = fs.readFileSync(addressesPagePath, 'utf8');
        assert.ok(addressesContent.includes('className="account-empty-btn"'), 'Addresses empty button must use account-empty-btn');
        assert.ok(addressesContent.includes('Add Address Now'), 'Addresses empty button text');
        assert.ok(!addressesContent.includes('color: \'#f5c518\'\n                                borderRadius: 10, fontSize: 13, fontWeight: 700, border: \'none\', cursor: \'pointer\',\n                            }}\n                        >\n                            <Plus size={14} style={{ verticalAlign: \'middle\', marginRight: 6 }} /> Add Address Now'), 'Old yellow button style removed');

        // Wishlist empty state button
        const wishlistContent = fs.readFileSync(wishlistPagePath, 'utf8');
        assert.ok(wishlistContent.includes('className="account-empty-btn"'), 'Wishlist empty button must use account-empty-btn');
        assert.ok(wishlistContent.includes('Browse Catalog'), 'Wishlist empty button text');
        assert.ok(!wishlistContent.includes('color: \'#f5c518\''), 'Wishlist empty button must not have yellow color');

        // Orders empty state button
        const ordersContent = fs.readFileSync(ordersPagePath, 'utf8');
        assert.ok(ordersContent.includes('className="account-empty-btn"'), 'Orders empty button must use account-empty-btn');
        assert.ok(ordersContent.includes('Start Shopping'), 'Orders empty button text');

        // Order Not Found empty state button
        const orderDetailContent = fs.readFileSync(orderDetailPath, 'utf8');
        assert.ok(orderDetailContent.includes('className="account-empty-btn"'), 'Order not found button must use account-empty-btn');
        assert.ok(orderDetailContent.includes('Back to Orders'), 'Order not found button text');
    });

    it('verifies EmptyAddressIllustration component implementation, animations, and accessibility', () => {
        const illustrationPath = path.join(process.cwd(), 'src/components/account/EmptyAddressIllustration.tsx');
        assert.ok(fs.existsSync(illustrationPath), 'EmptyAddressIllustration.tsx must exist');

        const illustrationContent = fs.readFileSync(illustrationPath, 'utf8');

        // Performance & SVG markup
        assert.ok(illustrationContent.includes('<svg'), 'Must render inline SVG');
        assert.ok(illustrationContent.includes('aria-hidden="true"'), 'Must have aria-hidden="true"');
        assert.ok(illustrationContent.includes('focusable="false"'), 'Must have focusable="false"');

        // GPU animations: transform and opacity
        assert.ok(illustrationContent.includes('@keyframes floatPin'), 'Must have floatPin animation');
        assert.ok(illustrationContent.includes('@keyframes pulseShadow'), 'Must have pulseShadow animation');
        assert.ok(illustrationContent.includes('@keyframes radarWave'), 'Must have radarWave animation');
        assert.ok(illustrationContent.includes('@keyframes ghostFade'), 'Must have ghostFade animation');

        // Accessibility & battery: prefers-reduced-motion and observer
        assert.ok(illustrationContent.includes('@media (prefers-reduced-motion: reduce)'), 'Must respect prefers-reduced-motion');
        assert.ok(illustrationContent.includes('IntersectionObserver'), 'Must observe viewport visibility');
        assert.ok(illustrationContent.includes('visibilitychange'), 'Must listen for page visibility change');

        // Color palette: black, white, and grays only (no yellow)
        assert.ok(!illustrationContent.includes('#f5c518'), 'Illustration must have NO yellow color');

        // Saved addresses page integration and layout centering
        const addressesContent = fs.readFileSync(addressesPagePath, 'utf8');
        assert.ok(addressesContent.includes('<EmptyAddressIllustration />'), 'Addresses page must render EmptyAddressIllustration');
        assert.ok(addressesContent.includes("display: 'flex'"), 'Addresses empty container must be flex column centered');
        assert.ok(addressesContent.includes("flexDirection: 'column'"), 'Addresses empty container must be flex column centered');
        assert.ok(addressesContent.includes("alignItems: 'center'"), 'Addresses empty container must be flex column centered');
        assert.ok(addressesContent.includes("textAlign: 'center'"), 'Addresses empty container must have text-align center');
    });

    it('verifies shared AddressForm component, phone normalization, validation, and mode parity', async () => {
        const addressFormPath = path.join(process.cwd(), 'src/components/account/AddressForm.tsx');
        assert.ok(fs.existsSync(addressFormPath), 'AddressForm.tsx must exist');

        const {
            normalizeBdPhone,
            isValidBdPhone,
            isValidEmail,
            buildFullAddressString,
        } = await import('../src/components/account/addressUtils.ts');

        // Legacy full address preservation check
        assert.equal(
            buildFullAddressString('Flat 4A', 'Road 12', '1212'),
            'Flat 4A, Road 12, 1212'
        );
        assert.equal(
            buildFullAddressString('House 10, Road 5', null, null),
            'House 10, Road 5'
        );

        // Phone normalization to +880
        assert.equal(normalizeBdPhone('01727785002'), '+8801727785002');
        assert.equal(normalizeBdPhone('+8801727785002'), '+8801727785002');
        assert.equal(normalizeBdPhone('8801727785002'), '+8801727785002');
        assert.equal(normalizeBdPhone('01812345678'), '+8801812345678');

        // Phone validity check
        assert.equal(isValidBdPhone('01727785002'), true);
        assert.equal(isValidBdPhone('+8801727785002'), true);
        assert.equal(isValidBdPhone('01227785002'), false); // 012 is invalid in BD
        assert.equal(isValidBdPhone('123'), false);

        // Optional email validation
        assert.equal(isValidEmail(''), true);
        assert.equal(isValidEmail('   '), true);
        assert.equal(isValidEmail('user@example.com'), true);
        assert.equal(isValidEmail('invalid-email'), false);

        const formContent = fs.readFileSync(addressFormPath, 'utf8');

        // Checkout-style delivery address fields
        assert.ok(formContent.includes('Auto Detect My Location'), 'Must render Auto Detect Location button');
        assert.ok(formContent.includes('Full Name *'), 'Must have Full Name field');
        assert.ok(formContent.includes('Phone Number *'), 'Must have Phone Number field');
        assert.ok(formContent.includes('Email Address (Optional)'), 'Must have optional Email Address field');
        assert.ok(formContent.includes('District *'), 'Must have District field');
        assert.ok(formContent.includes('City *'), 'Must have City field');
        assert.ok(formContent.includes('Full Address *'), 'Must have Full Address field');

        // Old legacy-only inputs must NOT be rendered in AddressForm UI
        assert.ok(!formContent.includes('<select'), 'Address label dropdown must not be shown in form UI');
        assert.ok(!formContent.includes('Postal Code *'), 'Postal code must not be a separate required field');

        // Mode differences
        assert.ok(formContent.includes("Save & Use"), 'Checkout mode submit button must be Save & Use');
        assert.ok(formContent.includes("Save Address"), 'Account mode submit button must be Save Address');
        assert.ok(formContent.includes("Set as default delivery address"), 'Account mode must show default checkbox');

        // Account Addresses Page uses shared AddressForm
        const addressesContent = fs.readFileSync(addressesPagePath, 'utf8');
        assert.ok(addressesContent.includes('<AddressForm'), 'Addresses page must render shared AddressForm');
        assert.ok(addressesContent.includes('mode="account"'), 'Addresses page must set mode="account"');

        // Checkout Page uses shared AddressForm
        const checkoutPath = path.join(process.cwd(), 'src/app/checkout/page.tsx');
        const checkoutContent = fs.readFileSync(checkoutPath, 'utf8');
        assert.ok(checkoutContent.includes('<AddressForm'), 'Checkout page must render shared AddressForm');
        assert.ok(checkoutContent.includes('mode="checkout"'), 'Checkout page must set mode="checkout"');
    });

    it('verifies modal body scroll lock, reference counting, portal rendering, and sticky footer', () => {
        const hookPath = path.join(process.cwd(), 'src/hooks/useBodyScrollLock.ts');
        const hookContent = fs.readFileSync(hookPath, 'utf8');
        assert.ok(hookContent.includes('lockCount'), 'Hook must maintain reference count for stacked overlays');
        assert.ok(hookContent.includes('savedOriginals'), 'Hook must save original body and html styles on primary lock');
        assert.ok(hookContent.includes("html.style.overflow = 'hidden'"), 'Hook must lock root documentElement overflow');
        assert.ok(hookContent.includes("body.style.overflow = 'hidden'"), 'Hook must lock body overflow');
        assert.ok(hookContent.includes('activeWheelListener'), 'Hook must register wheel listener to block backdrop bleed');
        assert.ok(hookContent.includes('activeTouchMoveListener'), 'Hook must register touchmove listener');
        assert.ok(hookContent.includes('activeKeyDownListener'), 'Hook must block page scroll keys');

        // Addresses page modal implementation
        const addressesContent = fs.readFileSync(addressesPagePath, 'utf8');
        assert.ok(addressesContent.includes('useBodyScrollLock(modalOpen || Boolean(deleteId))'), 'Addresses page must lock body scroll on modal or delete dialog open');
        assert.ok(addressesContent.includes('createPortal('), 'Modal must render in document.body portal');
        assert.ok(addressesContent.includes('role="dialog"'), 'Modal must have role="dialog"');
        assert.ok(addressesContent.includes('aria-modal="true"'), 'Modal must have aria-modal="true"');
        assert.ok(addressesContent.includes('aria-labelledby="address-modal-title"'), 'Modal must reference title via aria-labelledby');
        assert.ok(addressesContent.includes("overscrollBehavior: 'contain'"), 'Modal content must have overscrollBehavior: contain');
        assert.ok(addressesContent.includes('100dvh'), 'Modal content must use dvh units for viewport safety');
        assert.ok(addressesContent.includes("color: '#1a1a1a'"), 'Modal title must have high-contrast text color');
        assert.ok(addressesContent.includes('minHeight: 44'), 'Close button must have minimum 44px tap target');

        // Form sticky footer & auto-fit grid
        const formPath = path.join(process.cwd(), 'src/components/account/AddressForm.tsx');
        const formContent = fs.readFileSync(formPath, 'utf8');
        assert.ok(formContent.includes('address-form-footer'), 'Address form must have dedicated footer');
        assert.ok(formContent.includes("position: 'sticky'"), 'Address form footer must be sticky');
        assert.ok(formContent.includes('repeat(auto-fit, minmax(140px, 1fr))'), 'District and City must auto-fit to stack on narrow screens');

        // Empty state button responsive sizing
        const globalsPath = path.join(process.cwd(), 'src/app/globals.css');
        const globalsContent = fs.readFileSync(globalsPath, 'utf8');
        assert.ok(globalsContent.includes('min-width: 200px;'), 'Empty button must have min-width: 200px');
        assert.ok(globalsContent.includes('width: fit-content;'), 'Empty button must have width: fit-content');
        assert.ok(globalsContent.includes('max-width: 100%;'), 'Empty button must have max-width: 100%');
    });

    it('verifies parseLabelOption and validateAndCleanLabel handle Home, Office, and Custom', () => {
        // Parsing existing labels
        assert.deepEqual(parseLabelOption('Home'), { option: 'Home', customText: '' });
        assert.deepEqual(parseLabelOption('Office'), { option: 'Office', customText: '' });
        assert.deepEqual(parseLabelOption('Work'), { option: 'Custom', customText: 'Work' });
        assert.deepEqual(parseLabelOption('Parents House'), { option: 'Custom', customText: 'Parents House' });
        assert.deepEqual(parseLabelOption(''), { option: 'Home', customText: '' });
        assert.deepEqual(parseLabelOption(undefined), { option: 'Home', customText: '' });

        // Validation & cleaning
        assert.deepEqual(validateAndCleanLabel('Home', ''), { valid: true, label: 'Home' });
        assert.deepEqual(validateAndCleanLabel('Office', ''), { valid: true, label: 'Office' });
        assert.deepEqual(validateAndCleanLabel('Custom', '   '), { valid: false, label: '', error: 'Please enter a custom label name.' });
        assert.deepEqual(validateAndCleanLabel('Custom', ''), { valid: false, label: '', error: 'Please enter a custom label name.' });
        assert.deepEqual(validateAndCleanLabel('Custom', 'A'.repeat(21)), { valid: false, label: '', error: 'Custom label cannot exceed 20 characters.' });
        assert.deepEqual(validateAndCleanLabel('Custom', '  Vacation Home  '), { valid: true, label: 'Vacation Home' });
        assert.deepEqual(validateAndCleanLabel('Custom', 'Studio'), { valid: true, label: 'Studio' });
    });

    it('verifies AddressForm renders Label segmented control strictly in account mode with Custom input', () => {
        const formPath = path.join(process.cwd(), 'src/components/account/AddressForm.tsx');
        const formContent = fs.readFileSync(formPath, 'utf8');

        // Segmented selector only for account mode
        assert.ok(formContent.includes("mode === 'account'"), 'Label selector must only be conditioned on account mode');
        assert.ok(formContent.includes('role="radiogroup"'), 'Must have role=radiogroup for accessibility');
        assert.ok(formContent.includes('role="radio"'), 'Options must have role=radio');
        assert.ok(formContent.includes("'Home', 'Office', 'Custom'"), 'Options must be Home, Office, Custom');

        // Custom label input
        assert.ok(formContent.includes('Enter a label'), 'Custom input placeholder');
        assert.ok(formContent.includes('maxLength={20}'), 'Custom input max 20 chars');
        assert.ok(formContent.includes('customLabelText.length'), 'Custom input live counter');
        assert.ok(formContent.includes('customInputRef.current.focus()'), 'Must auto-focus custom input when revealed');

        // Saved Addresses Card Badges
        const addressesContent = fs.readFileSync(addressesPagePath, 'utf8');
        assert.ok(addressesContent.includes('<Tag size={16} color="#475569" />'), 'Custom label must render Tag icon');
        assert.ok(addressesContent.includes("textOverflow: 'ellipsis'"), 'Custom label must truncate with ellipsis');
        assert.ok(addressesContent.includes("flexWrap: 'nowrap'"), 'Badge row must not wrap on small screens');
    });
});
