const siteFooter = document.querySelector('[data-site-footer]');

if (siteFooter) {
  siteFooter.innerHTML = `
  <div class="zp-footer__inner">
    <div class="zp-footer__main">
      <div class="zp-footer__brand">
        <a href="index.html"><img class="zp-footer__mark" src="zupotsu-short-mark-transparent.webp" width="58" height="58" alt="Zupotsu home" loading="lazy" decoding="async"></a>
        <p>We help brands build and measure sports partnerships.</p>
      </div>
      <div class="zp-footer__column">
        <b>Explore</b>
        <a href="index.html">Home</a>
        <a href="index.html#capabilities">Ecosystem</a>
        <a href="catalogue.html">Catalogue</a>
        <a href="blogs.html">Insights</a>
      </div>
      <div class="zp-footer__column">
        <b>Company</b>
        <a href="index.html#team">About Zupotsu</a>
        <a href="team.html">Our team</a>
        <a href="index.html#voices">Testimonials</a>
      </div>
      <div class="zp-footer__column">
        <b>Platform</b>
        <a href="ai.html">Ask Zupotsu</a>
        <a href="faq.html">FAQ</a>
      </div>
      <div class="zp-footer__column">
        <b>Get in touch</b>
        <a href="contact.html">Contact</a>
        <a href="mailto:marketing@zupotsu.com">marketing@zupotsu.com</a>
        <a href="https://wa.me/919987831843">WhatsApp us</a>
        <a href="#">Back to top</a>
      </div>
      <a class="zp-footer__qr" href="https://wa.me/919987831843">
        <img src="zupotsu-whatsapp-qr.png" width="88" height="88" alt="" loading="lazy" decoding="async">
        <span>Scan to chat<br>on WhatsApp</span>
      </a>
    </div>
    <div class="zp-footer__bottom">
      <span>© Zupotsu 2026</span>
      <span class="zp-footer__status">Building sports momentum</span>
      <div class="zp-footer__socials">
        <a href="https://x.com/zupotsu" target="_blank" rel="noopener noreferrer" aria-label="Zupotsu on X"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.9 2.7h3.7l-8.1 9.2L24 21.3h-7.4l-5.8-7.6-6.7 7.6H.4l8.7-9.9L0 2.7h7.6L12.8 9l6.1-6.3Zm-1.3 16.5h2L6.5 4.6H4.4L17.6 19.2Z"/></svg></a>
        <a href="https://www.instagram.com/zupotsu/" target="_blank" rel="noopener noreferrer" aria-label="Zupotsu on Instagram"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"></rect><circle cx="12" cy="12" r="4"></circle><circle cx="17.4" cy="6.6" r="1"></circle></svg></a>
        <a href="https://www.linkedin.com/company/zupotsu/posts/" target="_blank" rel="noopener noreferrer" aria-label="Zupotsu on LinkedIn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.2 8.5H3.1V21h3.1V8.5ZM4.7 3A1.8 1.8 0 1 0 4.7 6.6 1.8 1.8 0 0 0 4.7 3ZM21 13.8c0-3.8-2-5.6-4.7-5.6-2.2 0-3.2 1.2-3.7 2v-1.7H9.5V21h3.1v-6.2c0-1.6.3-3.2 2.3-3.2 2 0 2 1.9 2 3.3V21H20v-7.2h1Z"/></svg></a>
        <a href="https://www.youtube.com/@zupotsu" target="_blank" rel="noopener noreferrer" aria-label="Zupotsu on YouTube"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M23 12s0-3.5-.5-5.2a3 3 0 0 0-2.1-2.1C18.7 4 12 4 12 4s-6.7 0-8.4.7a3 3 0 0 0-2.1 2.1C1 8.5 1 12 1 12s0 3.5.5 5.2a3 3 0 0 0 2.1 2.1C5.3 20 12 20 12 20s6.7 0 8.4-.7a3 3 0 0 0 2.1-2.1C23 15.5 23 12 23 12Zm-13.2 4.1V7.9l5.4 4.1-5.4 4.1Z"/></svg></a>
      </div>
    </div>
  </div>`;
}
