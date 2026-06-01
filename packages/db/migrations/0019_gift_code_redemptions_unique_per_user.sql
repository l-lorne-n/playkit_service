-- 保证「每个用户对同一兑换码只能兑换一次」。
--
-- 1) 先清理历史重复记录：对相同 (gift_code_id, user_id) 仅保留最早一条，
--    删除后来的重复行（否则唯一约束会创建失败）。gift_code_id 为 NULL 的行
--    不参与（NULL 在唯一约束中互不冲突）。
-- 2) 再加唯一约束。

DELETE FROM gift_code_redemptions
WHERE id IN (
  SELECT id FROM (
    SELECT
      id,
      ROW_NUMBER() OVER (
        PARTITION BY gift_code_id, user_id
        ORDER BY redeemed_at ASC, id ASC
      ) AS rn
    FROM gift_code_redemptions
    WHERE gift_code_id IS NOT NULL
  ) ranked
  WHERE ranked.rn > 1
);

ALTER TABLE gift_code_redemptions
  ADD CONSTRAINT gift_code_redemptions_gift_code_id_user_id_key
  UNIQUE (gift_code_id, user_id);
