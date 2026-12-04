(() => {
  const button = document.getElementById('copy-prompt');
  const status = document.getElementById('email-status');
  const promptField = document.getElementById('email-prompt');
  const expression = document.getElementById('email-expression').textContent;
  const portfolio = new URL(document.querySelector('link[rel="canonical"]').href);
  const prompt = [
    'What does this Python code print? Reply with just the email address.',
    '',
    `first_name, *_, last_name = "${portfolio.hostname}".split(".")[0].split("-")`,
    expression,
    'print(email)'
  ].join('\n');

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
        status.textContent = 'Copy the selected prompt below.';
        return;
      }
      button.focus();
    }
    promptField.hidden = true;
    status.textContent = 'Prompt copied.';
  });
  button.parentElement.hidden = false;
})();
