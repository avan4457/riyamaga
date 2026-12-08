import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';

@Injectable()
export class PasswordService {
  hash(password: string): Promise<string> {
    return hash(password);
  }

  verify(hash: string, password: string): Promise<boolean> {
    return verify(hash, password);
  }
}