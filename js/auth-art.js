// ============ TradeVault Auth Heading & Mode Switcher Sync ============
(function () {
    const headingBlock = document.getElementById('authHeadingBlock');
    const headingTitle = document.getElementById('authHeadingTitle');
    const headingSub = document.getElementById('authHeadingSub');
    const switchCopy = document.getElementById('authSwitchCopy');
    const loginForm = document.getElementById('loginForm');
    const signupForm = document.getElementById('signupForm');
    const otpForm = document.getElementById('otpForm');
    const recoveryForm = document.getElementById('recoveryForm');

    function syncHeaderCopy() {
        const isVisible = (el) => !!el && getComputedStyle(el).display !== 'none';
        if (isVisible(otpForm) || isVisible(recoveryForm)) {
            if (headingBlock) headingBlock.style.display = 'none';
            return;
        }
        if (headingBlock) headingBlock.style.display = '';
        if (isVisible(signupForm)) {
            if (headingTitle) headingTitle.textContent = 'Create account';
            if (headingSub) headingSub.textContent = 'Start tracking your trades with discipline';
            if (switchCopy) switchCopy.textContent = 'Already have an account?';
        } else {
            if (headingTitle) headingTitle.textContent = 'Log In';
            if (headingSub) headingSub.textContent = 'Continue to your trading journal';
            if (switchCopy) switchCopy.textContent = 'Don’t have an account?';
        }
    }

    const obsTargets = [loginForm, signupForm, otpForm, recoveryForm].filter(Boolean);
    if (typeof MutationObserver !== 'undefined' && obsTargets.length) {
        const observer = new MutationObserver(syncHeaderCopy);
        for (const el of obsTargets) {
            observer.observe(el, { attributes: true, attributeFilter: ['style', 'class'] });
        }
    }
    syncHeaderCopy();
})();
