export function noticeBody(facts, notice, link) {
  return [
    facts.event,
    facts.venue,
    notice.activity,
    notice.room && 'Room: ' + notice.room,
    notice.message,
    link,
  ]
    .filter(Boolean)
    .join('\n');
}
export function composeLink(channel, address, subject, body) {
  if (channel === 'email')
    return (
      'https://mail.google.com/mail/?' +
      new URLSearchParams({ view: 'cm', fs: '1', to: address, su: subject, body })
    );
  if (channel === 'sms') return 'sms:' + address + '?body=' + encodeURIComponent(body);
  return 'https://wa.me/' + address.replace(/^\+/, '') + '?text=' + encodeURIComponent(body);
}
