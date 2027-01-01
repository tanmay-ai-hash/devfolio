import { api } from '/shared/api.js';
import { onSubmit } from '/portal/common.js';
import { showCode } from '/portal/code.js';

onSubmit(document.getElementById('form'), async (fields) => {
  const email = fields.email.value.trim();
  const made = await api('/api/auth/reset', { method: 'POST', body: { email, code: fields.code.value, new: fields.new.value } });
  await showCode(made.recovery_code, email);   // the old one is used up
  location.replace('/home');
});
