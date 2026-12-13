import { describe, expect, it } from 'vitest';
import * as z from 'zod/mini';
import { BoardSchema } from '../src/model/format';

describe('공개 스키마', () => {
  // 형식을 바꿨다면 `npx vitest run -u` 로 schema/board.schema.json 을 갱신하세요
  it('schema/board.schema.json 이 코드와 같다', async () => {
    const json = JSON.stringify(z.toJSONSchema(BoardSchema), null, 2) + '\n';
    await expect(json).toMatchFileSnapshot('../schema/board.schema.json');
  });
});
