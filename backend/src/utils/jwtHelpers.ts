import { envConfig } from '@/config/env.config.js';
import jwt from 'jsonwebtoken';

export const signToken = async (userId: number, profileId: number) => {
  const secret = envConfig.JWT_SECRET;
  const expiresIn = envConfig.JWT_EXPIRES_IN;
  const payload = { userId, profileId };
  const signedToken = jwt.sign(payload, secret, { expiresIn });
  return signedToken;
};

export const verifyToken = (token: string): Promise<{ userId: number; profileId: number }> => {
  return new Promise((resolve, reject) => {
    jwt.verify(token, envConfig.JWT_SECRET, (err, decoded) => {
      if (err) return reject(err);
      resolve(decoded as { userId: number; profileId: number });
    });
  });
};
