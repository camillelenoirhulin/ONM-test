declare module 'nodemailer' {
  const nodemailer: {
    createTransport(url: string): { sendMail(options: Record<string, unknown>): Promise<unknown> };
  };
  export default nodemailer;
}
