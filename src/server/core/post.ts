import { reddit } from '@devvit/web/server';

export const createPost = async () => {
  const date = new Date().toISOString().slice(0, 10);
  return await reddit.submitCustomPost({
    title: `Daily Orbit — ${date}: slingshot the probe home 🛰️`,
  });
};
