import z from 'zod';

export const authValidation = {
  registerInput: z.object({
    name: z.string().min(3, 'Name must be at least 3 characters long'),
    email: z.email(),
    password: z.string().min(8, 'Password must be at least 8 characters long'),
  }),
  loginInput: z.object({
    email: z.email(),
    password: z.string(),
  }),
  changePasswordInput: z.object({
    currentPassword: z.string(),
    newPassword: z.string().min(8, 'New Password must be at least 8 characters long'),
  }),
  updateUserInput: z.object({
    email: z.email(),
    name: z.string().min(3, 'Name must be at least 3 characters long'),
  }),
};
