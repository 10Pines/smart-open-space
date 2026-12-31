import { useState } from 'react';
import { Box, Button, Text, TextInput } from 'grommet';
import { useLocation } from 'react-router-dom';

export default function ShareTalkButton({ title }) {
  const { pathname } = useLocation();
  const [status, setStatus] = useState(null);
  const link = new URL(window.location.origin);
  link.pathname = pathname;
  link.searchParams.set('utm_source', 'app');
  link.searchParams.set('utm_medium', 'share');

  async function shareTalk() {
    setStatus(null);
    try {
      if (navigator.share) {
        await navigator.share({ title, url: link.href });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link.href);
        setStatus('copied');
      } else {
        setStatus('manual');
      }
    } catch (error) {
      if (error.name !== 'AbortError') setStatus('manual');
    }
  }

  return (
    <Box gap="small">
      <Button label="Compartir" onClick={shareTalk} />
      {status === 'copied' && <Text role="status">Enlace copiado.</Text>}
      {status === 'manual' && (
        <>
          <Text role="status">Copiá el enlace para compartir esta charla.</Text>
          <TextInput
            aria-label="Enlace de la charla"
            value={link.href}
            readOnly
            onFocus={(event) => event.target.select()}
          />
        </>
      )}
    </Box>
  );
}
