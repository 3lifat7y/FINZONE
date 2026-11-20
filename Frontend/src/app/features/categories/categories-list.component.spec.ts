import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of } from 'rxjs';
import { signal as ngSignal } from '@angular/core';
import { CategoriesListComponent } from './categories-list.component';
import { CategoriesService } from '../../core/services/categories.service';
import { ToastService } from '../../core/services/toast.service';
import { CategoryDto } from '../../core/models/category.models';

describe('CategoriesListComponent', () => {
  let component: CategoriesListComponent;
  let fixture: ComponentFixture<CategoriesListComponent>;
  let categoriesServiceSpy: jasmine.SpyObj<CategoriesService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;

  const mockCategories: CategoryDto[] = [
    {
      id: 1,
      name: 'عطور شرقية',
      description: 'دهن العود والمسك',
      createdAtUtc: '2026-11-01T10:00:00Z',
      lastModifiedAtUtc: null
    },
    {
      id: 2,
      name: 'مستحضرات عناية',
      description: 'سيروم ولوشن',
      createdAtUtc: '2026-11-02T10:00:00Z',
      lastModifiedAtUtc: null
    }
  ];

  beforeEach(async () => {
    categoriesServiceSpy = jasmine.createSpyObj('CategoriesService', [
      'getCategories',
      'deleteCategory'
    ], {
      categories: ngSignal(mockCategories),
      isLoading: ngSignal(false)
    });

    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);
    categoriesServiceSpy.getCategories.and.returnValue(of(mockCategories));

    await TestBed.configureTestingModule({
      imports: [CategoriesListComponent],
      providers: [
        { provide: CategoriesService, useValue: categoriesServiceSpy },
        { provide: ToastService, useValue: toastServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(CategoriesListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the component and load categories on init', () => {
    expect(component).toBeTruthy();
    expect(categoriesServiceSpy.getCategories).toHaveBeenCalled();
    expect(component.categories().length).toBe(2);
  });

  it('should trigger debounced search on input change', fakeAsync(() => {
    component.onSearchChange('شرقية');
    expect(component.searchQuery()).toBe('شرقية');

    tick(350);
    expect(categoriesServiceSpy.getCategories).toHaveBeenCalledWith('شرقية');
  }));

  it('should clear search query and reload all categories', () => {
    component.searchQuery.set('بحث سابق');
    component.clearSearch();

    expect(component.searchQuery()).toBe('');
    expect(categoriesServiceSpy.getCategories).toHaveBeenCalled();
  });

  it('should manage modal open/close states for create and edit', () => {
    component.openCreateModal();
    expect(component.isModalOpen()).toBeTrue();
    expect(component.selectedCategory()).toBeNull();

    component.openEditModal(mockCategories[0]);
    expect(component.isModalOpen()).toBeTrue();
    expect(component.selectedCategory()).toEqual(mockCategories[0]);

    component.closeModal();
    expect(component.isModalOpen()).toBeFalse();
    expect(component.selectedCategory()).toBeNull();
  });

  it('should execute delete on confirmation', () => {
    categoriesServiceSpy.deleteCategory.and.returnValue(of(undefined));

    component.confirmDelete(mockCategories[0]);
    expect(component.isDeleteModalOpen()).toBeTrue();
    expect(component.categoryToDelete()).toEqual(mockCategories[0]);

    component.executeDelete();

    expect(categoriesServiceSpy.deleteCategory).toHaveBeenCalledWith(1);
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
    expect(component.isDeleteModalOpen()).toBeFalse();
  });
});
