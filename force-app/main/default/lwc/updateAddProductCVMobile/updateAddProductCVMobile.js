import { LightningElement, api, track, wire } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { getObjectInfo } from 'lightning/uiObjectInfoApi';
import PROD_OBJECT from '@salesforce/schema/Product__c';
import { getPicklistValues } from 'lightning/uiObjectInfoApi';
import prodFamily from '@salesforce/schema/Product__c.Product_Family__c';

import getPriceBooks from '@salesforce/apex/getPriceBooks.getPriceBookIds';
import priorityPrice from '@salesforce/apex/getPriceBooks.priorityBestPrice';
import searchTag from '@salesforce/apex/quickPriceSearchTag.cpqSearchTag';

import { priorityPricing } from 'c/helperOMS';
import { spellCheck, programBuilderSearchString, uniqVals } from 'c/tagHelper';
import { mergePricing } from 'c/internHelper';

const REGEX_SOSL_RESERVED = /(\?|&|\||!|\{|\}|\[|\]|\(|\)|\^|~|\*|:|"|\+|\\)/g;
const REGEX_STOCK_RES = /(stock|sock|limited|limted|lmited|limit|close-out|close out|closeout|close  out|exempt|exmpet|exemept|southern stock|southernstock|southner stock)/g;
const REGEX_COMMA = /(,)/g;
const REGEX_24D = /2,4-D|2 4-d|2, 4-D/gi;
const REGEX_WAREHOUSE = /wh\s*\d\d\d/gi;
const REGEX_WHITESPACE = /\s/g;

export default class UpdateAddProductCVMobile extends LightningElement{
     @api recordId;
    @api accid;
    @api apdate;

    @track prod = [];
    @track selection = [];

    isLoading = false;
    viewSearch = true;
    viewMode = 'search';

    pfOptions;
    pbids = [];

    @wire(getPriceBooks, { accountId: '$accid' })
    wiredBooks({ data, error }) {
        if (data) {
            this.pbids = [...priorityPricing(data).priceBookIdArray];
        } else if (error) {
            // eslint-disable-next-line no-console
            console.error(error);
        }
    }

    @wire(getObjectInfo, { objectApiName: PROD_OBJECT })
    prodInfo;

    @wire(getPicklistValues, {
        recordTypeId: '$prodInfo.data.defaultRecordTypeId',
        fieldApiName: prodFamily
    })
    wiredPickListValues({ data, error }) {
        if (data) {
            this.pfOptions = data.values;
        } else if (error) {
            // eslint-disable-next-line no-console
            console.log(error);
        }
    }

    get isSearchMode() {
        return this.viewMode === 'search';
    }

    get isCartMode() {
        return this.viewMode === 'cart';
    }

    get cartCount() {
        return this.selection?.length || 0;
    }

    get hasResults() {
        return Array.isArray(this.prod) && this.prod.length > 0;
    }

    handleKey(event) {
        if (event.key === 'Enter') {
            this.advancedSearch();
        }
    }

    showSearch() {
        this.viewMode = 'search';
    }

    showCart() {
        this.viewMode = 'cart';
    }

    closeAdd() {
        this.dispatchEvent(new CustomEvent('done'));
    }

    async advancedSearch() {
        const input = this.template.querySelector('[data-value="searchInput"]');
        const rawValue = input?.value?.trim()?.toLowerCase() || '';

        this.whSearch = rawValue.replace(REGEX_WHITESPACE, '').match(REGEX_WAREHOUSE);
        this.stock = rawValue.match(REGEX_STOCK_RES);
        this.searchTerm = rawValue
            .replace(REGEX_24D, '2 4-D')
            .replace(REGEX_SOSL_RESERVED, '?')
            .replace(REGEX_COMMA, ' and ')
            .replace(REGEX_STOCK_RES, '')
            .replace(REGEX_WAREHOUSE, '')
            .trim();

        if (this.searchTerm.length < 2) {
            this.dispatchEvent(
                new ShowToastEvent({
                    title: 'Enter more detail',
                    message: 'Please enter at least 2 characters to search.',
                    variant: 'warning'
                })
            );
            return;
        }

        if (this.stock) {
            this.stock = spellCheck(this.stock[0]);
        }

        const buildSearchInfo = programBuilderSearchString(
            this.searchTerm,
            this.stock,
            this.whSearch
        );

        const searchQuery = buildSearchInfo.builtTerm;
        const searchRacks = buildSearchInfo.wareHouseSearch;
        const backUpQuery = buildSearchInfo.backUpQuery;
        const warehouseCode = buildSearchInfo.warehouseCode;

        this.isLoading = true;

        try {
            const data = await searchTag({
                searchKey: searchQuery,
                searchWareHouse: searchRacks,
                backUpSearch: backUpQuery,
                warehouseKey: warehouseCode
            });

            const tags = data.tags || [];
            const backUpSearchUsed = data.backUpSearchUsed;
            const pricing = data.pricing || [];

            const once = tags.length > 1 ? await uniqVals(tags) : tags;

            let final = mergePricing(once, 'Product__c', pricing, 'Product2Id', 'Level_1_UserView__c');
            final = mergePricing(final, 'Product__c', pricing, 'Product2Id', 'Floor_Margin__c');
            final = mergePricing(final, 'Product__c', pricing, 'Product2Id', 'Level_2_UserView__c');
            final = mergePricing(final, 'Product__c', pricing, 'Product2Id', 'Product_Cost__c');
            final = mergePricing(final, 'Product__c', pricing, 'Product2Id', 'Level_2_Margin__c');
            final = mergePricing(final, 'Product__c', pricing, 'Product2Id', 'Floor_Price__c');

            this.prod = final.map((item) => ({
                rowLabel: this.isAlreadySelected(item.Product__c) ? 'Added' : 'Add',
                rowVariant: this.isAlreadySelected(item.Product__c) ? 'neutral' : 'brand',
                Name: item.Product__r?.ERP_Name__c || item.Product_Name__c,
                Code: item.Product_Code__c,
                Product_Status__c: item.Stock_Status__c,
                Price: item.Product__r?.Agency_Pricing__c ? item.Floor_Price__c : item.Level_2_UserView__c,
                Id: item.Product__c,
                Product2Id: item.Product__c,
                Product__c: item.Product__c,
                Product_Type__c: item.Product__r?.Product_Type__c,
                Website_Label__c: item.Product__r?.Website_Label__c,
                Floor_Price__c: item.Floor_Price__c,
                Level_1_UserView__c: item.Level_1_UserView__c,
                Level_2_UserView__c: item.Level_2_UserView__c,
                Level_2_Margin__c: item.Level_2_Margin__c,
                Agency_Product__c: item.Product__r?.Agency_Pricing__c,
                Product_Cost__c: item.Product_Cost__c,
                Product_Size__c: item.Product__r?.Size__c,
                nVal: item.Product__r?.N__c,
                pVal: item.Product__r?.P__c,
                kVal: item.Product__r?.K__c,
                isFert: item.Product__r?.hasFertilizer__c,
                galWeight: item.Product__r?.X1_Gallon_Weight__c
            }));

            if (backUpSearchUsed) {
                this.prod = [
                    {
                        Id: 'notice-row',
                        Name: `Not yet tagged for ${this.whSearch}, confirm inventory after selection`,
                        Code: '',
                        Product_Status__c: '',
                        Price: '',
                        rowLabel: '',
                        rowVariant: 'neutral'
                    },
                    ...this.prod
                ];
            }
        } catch (error) {
            this.dispatchEvent(
                new ShowToastEvent({
                    title: 'Search error',
                    message: error?.body?.message || 'Unable to search products.',
                    variant: 'error'
                })
            );
        } finally {
            this.isLoading = false;
        }
    }

    isAlreadySelected(productId) {
        return this.selection.some((item) => item.Product__c === productId);
    }

    async handleAddClick(event) {
        const rowId = event.target.dataset.id;
        const row = this.prod.find((item) => item.Id === rowId);

        if (!row || row.rowLabel === 'Added' || row.Id === 'notice-row') {
            return;
        }

        try {
            const priceInfo = await priorityPrice({
                priceBookIds: this.pbids,
                productId: row.Product2Id
            });

            const pricing = priceInfo?.[0];
            if (!pricing) return;

            const newProd = {
                rowName: row.Name,
                rowId: row.Id,
                rowCode: row.Code,
                rowProduct: row.Product2Id,
                rowProdType: row.Product_Type__c,
                rowUnitPrice: pricing.UnitPrice,
                alt_PBE_Id: pricing.Id,
                alt_PB_Name: pricing.Pricebook2?.Name,
                alt_PB_Id: pricing.Pricebook2Id,
                rowFlrPrice: row.Floor_Price__c,
                rowLevelOne: row.Level_1_UserView__c,
                rowMargin: pricing.List_Margin_Calculated__c,
                rowAgency: row.Agency_Product__c,
                rowCost: row.Product_Cost__c,
                rowSize: row.Product_Size__c,
                rowN: row.nVal,
                rowP: row.pVal,
                rowK: row.kVal,
                isFert: row.isFert,
                galWeight: row.galWeight,
                rowWebSiteLabel: row.Website_Label__c
            };

            this.selection = [
                ...this.selection,
                {
                    Id: row.Id,
                    Name: row.Name,
                    Product__c: row.Product2Id
                }
            ];

            this.prod = this.prod.map((item) =>
                item.Id === rowId
                    ? { ...item, rowLabel: 'Added', rowVariant: 'neutral' }
                    : item
            );

            this.dispatchEvent(new CustomEvent('newprod', { detail: newProd }));
        } catch (error) {
            this.dispatchEvent(
                new ShowToastEvent({
                    title: 'Pricing error',
                    message: error?.body?.message || 'Unable to load pricing for product.',
                    variant: 'error'
                })
            );
        }
    }

    handleHistoricData() {
        this.viewSearch = true;
    }

    viewHistoric() {
        this.viewSearch = false;
    }

    async handleHistoricProducts(event) {
        const detail = event.detail;

        try {
            const priceInfo = await priorityPrice({
                priceBookIds: this.pbids,
                productId: detail.Product__c
            });

            const pricing = priceInfo?.[0];
            if (!pricing) return;

            if (this.isAlreadySelected(detail.Product__c)) {
                return;
            }

            this.selection = [
                ...this.selection,
                {
                    Id: detail.Product__c,
                    Name: detail.Name,
                    Product__c: detail.Product__c
                }
            ];

            this.dispatchEvent(
                new CustomEvent('hisprod', {
                    detail: {
                        Id: detail.Id,
                        Name: detail.Name,
                        Product__c: detail.Product__c,
                        ProductCode: detail.ProductCode,
                        Product_Type__c: detail.Product_Type__c,
                        UnitPrice: pricing.UnitPrice,
                        alt_PBE_Id: pricing.Id,
                        alt_PB_Name: pricing.Pricebook2?.Name,
                        alt_PB_Id: pricing.Pricebook2Id,
                        floorPrice: pricing.Floor_Price__c,
                        unitCost: detail.agency ? '' : pricing.Product_Cost__c,
                        margin: detail.agency ? '' : pricing.List_Margin_Calculated__c,
                        agency: detail.agency,
                        nVal: detail.nVal,
                        pVal: detail.pVal,
                        kVal: detail.kVal,
                        Product_Size__c: detail.Product_Size__c,
                        isFert: detail.isFert,
                        galWeight: detail.galWeight,
                        goodPrice: pricing.UnitPrice >= pricing.Floor_Price__c,
                        title: `Unit Price - Flr $${pricing.Floor_Price__c}`,
                        labelURL: detail.labelURL
                    }
                })
            );
        } catch (error) {
            this.dispatchEvent(
                new ShowToastEvent({
                    title: 'Pricing error',
                    message: error?.body?.message || 'Unable to load pricing for historic product.',
                    variant: 'error'
                })
            );
        }
    }

    handleRemove(event) {
        const prodId = event.detail;

        this.selection = this.selection.filter((item) => item.Id !== prodId);

        this.prod = this.prod.map((item) =>
            item.Id === prodId
                ? { ...item, rowLabel: 'Add', rowVariant: 'brand' }
                : item
        );
    }
}