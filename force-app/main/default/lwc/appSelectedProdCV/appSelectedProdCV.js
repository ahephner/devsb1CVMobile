import { LightningElement, api } from 'lwc';

export default class AppSelectedProdCV extends LightningElement{
        @api selection = [];

    get hasSelectedProducts() {
        return Array.isArray(this.selection) && this.selection.length > 0;
    }

    removeProd(event) {
        this.dispatchEvent(
            new CustomEvent('update', {
                detail: event.target.name
            })
        );
    }
}