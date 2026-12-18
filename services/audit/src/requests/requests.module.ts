import { Module } from '@nestjs/common';
import { RequestsService } from './requests.service';
import { RequestsController } from './requests.controller';
import { SelfRequestsController } from './self-requests.controller';
import { SelfRequestsService } from './self-requests.service';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  // Register /self before the generic GET /:id, including when the pilot is off.
  controllers: [SelfRequestsController, RequestsController],
  providers: [SelfRequestsService, RequestsService],
  exports: [RequestsService],
})
export class RequestsModule {}
