import { Injectable } from '@nestjs/common';
import type {
  AdminChatMessage,
  AdminChatMessageInput,
  AdminContentList,
} from '@pss/shared';
import { DatabaseService } from '../database/database.service.js';
import { isMissingRow, notFound, sortedByText } from './content-http.js';

interface ChatRow {
  id: string;
  text: string;
  odklejkaMin: number;
  odklejkaMax: number;
  moment: AdminChatMessage['moment'];
  updatedByLogin: string | null;
}

const SELECT = {
  id: true,
  text: true,
  odklejkaMin: true,
  odklejkaMax: true,
  moment: true,
  updatedByLogin: true,
} as const;

function view(row: ChatRow): AdminChatMessage {
  return {
    id: row.id,
    text: row.text,
    odklejka: { from: row.odklejkaMin, to: row.odklejkaMax },
    moment: row.moment,
    updatedByLogin: row.updatedByLogin,
  };
}

function columns(input: AdminChatMessageInput, author: string) {
  return {
    updatedByLogin: author,
    text: input.text,
    odklejkaMin: input.odklejka.from,
    odklejkaMax: input.odklejka.to,
    moment: input.moment,
  };
}

/** Chat messages of the content API (docs/16-admin-content.md). */
@Injectable()
export class ChatMessagesService {
  constructor(private readonly database: DatabaseService) {}

  async list(): Promise<AdminContentList<AdminChatMessage>> {
    const rows = await this.database.client.chatMessage.findMany({
      select: SELECT,
    });
    return { items: sortedByText(rows, (row) => row.text).map(view) };
  }

  async get(id: string): Promise<AdminChatMessage> {
    const row = await this.database.client.chatMessage.findUnique({
      where: { id },
      select: SELECT,
    });
    if (row === null) throw notFound();
    return view(row);
  }

  async create(
    input: AdminChatMessageInput,
    author: string,
  ): Promise<AdminChatMessage> {
    const row = await this.database.client.chatMessage.create({
      data: columns(input, author),
      select: SELECT,
    });
    return view(row);
  }

  async update(
    id: string,
    input: AdminChatMessageInput,
    author: string,
  ): Promise<AdminChatMessage> {
    try {
      const row = await this.database.client.chatMessage.update({
        where: { id },
        data: columns(input, author),
        select: SELECT,
      });
      return view(row);
    } catch (error) {
      if (isMissingRow(error)) throw notFound();
      throw error;
    }
  }

  async remove(id: string): Promise<void> {
    try {
      await this.database.client.chatMessage.delete({ where: { id } });
    } catch (error) {
      if (isMissingRow(error)) throw notFound();
      throw error;
    }
  }
}
