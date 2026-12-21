// Use the browser's attachment handling; no large in-memory Blob and no synthetic
// download link to a blob URL. Only a scoped, expiring ticket is sent in the POST body.
export function submitDocumentDownload(ticket: string) {
  const form=document.createElement("form");
  form.method="POST";
  form.action="/api/downloads/file";
  form.target="_self";
  form.style.display="none";
  const input=document.createElement("input");
  input.type="hidden";
  input.name="ticket";
  input.value=ticket;
  form.append(input);
  document.body.append(form);
  try { form.submit(); } finally { window.setTimeout(()=>form.remove(),1000); }
}
