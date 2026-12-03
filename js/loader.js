// ============ TradeVault Boot ============
(function () {
    if (window.__tvBootLoaded) return;
    window.__tvBootLoaded = 1;

    ['js/navbar.js?v=4'].forEach(function (src) {
        var s = document.createElement('script');
        s.src = src;
        document.head.appendChild(s);
    });
})();
