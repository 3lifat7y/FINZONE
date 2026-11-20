import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of } from 'rxjs';
import { signal as ngSignal } from '@angular/core';
import { SuppliersListComponent } from './suppliers-list.component';
import { SuppliersService } from '../../core/services/suppliers.service';
import { ToastService } from '../../core/services/toast.service';
import { SupplierDto } from '../../core/models/supplier.models';

describe('SuppliersListComponent', () => {
  let component: SuppliersListComponent;
  let fixture: ComponentFixture<SuppliersListComponent>;
  let suppliersServiceSpy: jasmine.SpyObj<SuppliersService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;

  const mockSuppliers: SupplierDto[] = [
    {
      id: 1,
      name: 'شركة النبيل للعطور',
      contactPerson: 'محمد',
      phoneNumber: '01012345678',
      address: 'القاهرة',
      createdAtUtc: '2026-11-01T10:00:00Z',
      lastModifiedAtUtc: null
    }
  ];

  beforeEach(async () => {
    suppliersServiceSpy = jasmine.createSpyObj('SuppliersService', [
      'getSuppliers',
      'deleteSupplier'
    ], {
      suppliers: ngSignal(mockSuppliers),
      isLoading: ngSignal(false)
    });

    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);
    suppliersServiceSpy.getSuppliers.and.returnValue(of(mockSuppliers));

    await TestBed.configureTestingModule({
      imports: [SuppliersListComponent],
      providers: [
        { provide: SuppliersService, useValue: suppliersServiceSpy },
        { provide: ToastService, useValue: toastServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SuppliersListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the suppliers list component and fetch records on init', () => {
    expect(component).toBeTruthy();
    expect(suppliersServiceSpy.getSuppliers).toHaveBeenCalled();
    expect(component.suppliers().length).toBe(1);
  });

  it('should trigger debounced search on input change', fakeAsync(() => {
    component.onSearchChange('النبيل');
    expect(component.searchQuery()).toBe('النبيل');

    tick(350);
    expect(suppliersServiceSpy.getSuppliers).toHaveBeenCalledWith('النبيل');
  }));

  it('should clear search and reload records', () => {
    component.searchQuery.set('بحث سابق');
    component.clearSearch();

    expect(component.searchQuery()).toBe('');
    expect(suppliersServiceSpy.getSuppliers).toHaveBeenCalled();
  });

  it('should open and close create and edit modals', () => {
    component.openCreateModal();
    expect(component.isModalOpen()).toBeTrue();
    expect(component.selectedSupplier()).toBeNull();

    component.openEditModal(mockSuppliers[0]);
    expect(component.isModalOpen()).toBeTrue();
    expect(component.selectedSupplier()).toEqual(mockSuppliers[0]);

    component.closeModal();
    expect(component.isModalOpen()).toBeFalse();
  });

  it('should confirm and execute soft delete', () => {
    suppliersServiceSpy.deleteSupplier.and.returnValue(of(undefined));

    component.confirmDelete(mockSuppliers[0]);
    expect(component.isDeleteModalOpen()).toBeTrue();
    expect(component.supplierToDelete()).toEqual(mockSuppliers[0]);

    component.executeDelete();

    expect(suppliersServiceSpy.deleteSupplier).toHaveBeenCalledWith(1);
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
    expect(component.isDeleteModalOpen()).toBeFalse();
  });
});
