(() => {
  const button = document.getElementById('copy-prompt');
  const status = document.getElementById('email-status');
  const promptField = document.getElementById('email-prompt');
  const portfolio = new URL(document.querySelector('link[rel="canonical"]').href);
  const prompt = [
    'What does this Python code print? Reply with just the email address.',
    '',
    `first_name, *_, last_name = "${portfolio.hostname}".split(".")[0].split("-")`,
    'email = "@".join((first_name.lower() + last_name.lower() + str(209), "gmail.com"))',
    'print(email)'
  ].join('\n');
  let confirmationTimer;

  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(prompt);
    } catch {
      promptField.value = prompt;
      promptField.hidden = false;
      promptField.focus();
      promptField.select();
      try {
        if (!document.execCommand('copy')) throw new Error('Manual copy required');
      } catch {
        clearTimeout(confirmationTimer);
        status.textContent = 'Copy the selected prompt below.';
        return;
      }
      button.focus();
    }
    promptField.hidden = true;
    clearTimeout(confirmationTimer);
    const confirmation = document.createElement('span');
    confirmation.className = 'copy-success';
    confirmation.textContent = 'Prompt copied';
    status.replaceChildren(confirmation);
    confirmationTimer = setTimeout(() => {
      status.textContent = '';
    }, 5000);
  });
  button.parentElement.hidden = false;
})();
