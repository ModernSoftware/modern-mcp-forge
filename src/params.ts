import { defineParams } from '@sveltejs/kit/params';

export const params = defineParams({
  upstream: (value: string) =>
    value === 'bridge' || value === 'external' ? value : undefined
});
