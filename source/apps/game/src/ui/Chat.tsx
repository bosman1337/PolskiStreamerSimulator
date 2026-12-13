import { useId } from 'react';
import { Panel } from './Panel';

export type ChatMessage = {
  nick: string;
  text: string;
};

export type ChatProps = {
  messages: readonly ChatMessage[];
};

/**
 * The viewers' chat. The messages are decoration, so the list is not a live
 * region and a new message is not announced (docs/07-ui.md, Accessibility).
 */
export function Chat({ messages }: ChatProps) {
  const headingId = useId();

  return (
    <Panel as="section" className="pss-chat" aria-labelledby={headingId}>
      <h3 id={headingId}>Czat</h3>
      <ul>
        {messages.map(({ nick, text }, index) => (
          <li key={`${index}-${nick}`}>
            <b>{nick}:</b> {text}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
