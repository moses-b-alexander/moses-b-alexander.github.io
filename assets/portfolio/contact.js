(() => {
  const button = document.getElementById('copy-email');
  const status = document.getElementById('email-status');
  const addressField = document.getElementById('email-address');
  const portfolio = new URL(document.querySelector('link[rel="canonical"]').href);
  const names = portfolio.hostname.split('.')[0].split('-');
  const email = names[0] + names[names.length - 1] + '209@gmail.com';

  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(email);
    } catch {
      addressField.value = email;
      addressField.hidden = false;
      addressField.focus();
      addressField.select();
      try {
        if (!document.execCommand('copy')) throw new Error('Manual copy required');
      } catch {
        status.textContent = 'Copy the selected address.';
        return;
      }
      button.focus();
    }
    addressField.hidden = true;
    status.textContent = 'Email copied.';
  });
  button.parentElement.hidden = false;
})();
