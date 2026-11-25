import { Pipe, PipeTransform, inject } from '@angular/core';
import { TenantStateService } from '../../core/services/tenant-state.service';

@Pipe({
  name: 'storeCurrency',
  standalone: true,
  pure: false
})
export class StoreCurrencyPipe implements PipeTransform {
  private readonly tenantState = inject(TenantStateService);

  transform(value?: number | string | null, includeValue = false): string {
    const symbol = this.tenantState.currencyLabel();
    if (!includeValue) {
      return symbol;
    }
    const num = typeof value === 'string' ? parseFloat(value) : value;
    const formatted = typeof num === 'number' && !Number.isNaN(num) ? num.toFixed(2) : '0.00';
    return `${formatted} ${symbol}`;
  }
}
